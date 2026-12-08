/* global $ */
(function ($) {
    "use strict";

    // Estado de la aplicación. Los JSON de listados se mantienen ampliables.
    const state = {
        acciones: {},
        accionesInfo: {},
        ui: {},
        options: null,
        mode: "keyboard_normal",
        legacyKeyboard: false,
        tempModes: {},
        keyCodesBase: {},
        keyCodes: {},
        region: "EN_US",
        lang: "ES",
        quality: "lq",
        groupByCat: true,
        splitCount: 3,
        compactMode: false,
        resizeCollapseTimer: null,
        depotHistory: [],
        defaultsList: [],
        pendingAssign: null,
        capturedCode: null,
        captureHover: false,
        blockContextMenu: false
    };

    const REGIONS = ["EN_US", "EN_UK", "ES_LAT", "ES_ES"];
    const MAX_ASSIGNS = 3;

    // Rutas originales de iconos de input (se resuelven a blob URL al iniciar)
    const INPUT_ICON_PATHS = {
        0: "img/ui/input/mouse/m_primario.png",
        1: "img/ui/input/mouse/m_secundario.png",
        2: "img/ui/input/mouse/m_rueda_click.png",
        3: "img/ui/input/mouse/m_boton_2.png",
        4: "img/ui/input/mouse/m_boton_1.png",
        5: "img/ui/input/mouse/m_rueda_arriba.png",
        6: "img/ui/input/mouse/m_rueda_abajo.png",
        9: "img/ui/input/otro/k_tab.png",
        16: "img/ui/input/otro/k_shift.png",
        37: "img/ui/input/flecha/k_flecha_izquierda.png",
        38: "img/ui/input/flecha/k_flecha_arriba.png",
        39: "img/ui/input/flecha/k_flecha_derecha.png",
        40: "img/ui/input/flecha/k_flecha_abajo.png"
    };
    // INPUT_ICONS se rellena con blob URLs tras preloadImages()
    const INPUT_ICONS = {};

    const UI_ASSET_PATHS = [
        "img/ui/checkbox/ui_check.png",
        "img/ui/checkbox/ui_check_on.png",
        "img/ui/radio/ui_radio.png",
        "img/ui/radio/ui_radio_on.png",
        "img/ui/flechas/ver.png",
        "img/ui/flechas/ver_sel.png",
        "img/ui/input/lat.png",
        "img/ui/input/mid.png",
        "img/ui/input/mouse/m_icono.png",
        "img/ui/otro/ui_info.png"
    ].concat(Object.keys(INPUT_ICON_PATHS).map(function (k) { return INPUT_ICON_PATHS[k]; }));

    // path → blob URL
    const blobUrls = {};

    const CAT_ORDER = ["movimiento", "mecanicas", "equipamiento", "camara", "mapa", "interfaz", "extra"];
    // Códigos sintéticos para mouse (no colisionan con keyCode de teclado 0-255)
    // Códigos de mouse según configuración del juego (kc_raw)
    // Browser button: 0 left, 1 middle, 2 right, 3 back, 4 forward
    // Config:        0 primary, 2 middle, 1 secondary, 3/4 laterales, 5/6 rueda
    const MOUSE_BTN_TO_CODE = { 0: 0, 1: 2, 2: 1, 3: 3, 4: 4 };
    const MOUSE_WHEEL_UP = 5;
    const MOUSE_WHEEL_DOWN = 6;
    const MOUSE_CODES = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true };
    // e.code → etiqueta L/R cuando location no alcanza
    const CODE_LR = {
        ControlLeft: "L_CONTROL",
        ControlRight: "R_CONTROL",
        ShiftLeft: "L_SHIFT",
        ShiftRight: "R_SHIFT",
        AltLeft: "L_ALT",
        AltRight: "R_ALT",
        MetaLeft: "L_META",
        MetaRight: "R_META"
    };

    // ---------- Utilidades ----------

    function toast(msg, type) {
        const $t = $("<div>").addClass("toast").addClass(type || "").text(msg);
        $("#toast-container").append($t);
        setTimeout(function () { $t.addClass("show"); }, 10);
        setTimeout(function () {
            $t.removeClass("show");
            setTimeout(function () { $t.remove(); }, 300);
        }, 4200);
    }

    function assetUrl(path) {
        if (!path) return path;
        return blobUrls[path] || path;
    }

    // ---------- i18n de la interfaz ----------

    function uiValue(key) {
        const parts = String(key).split(".");
        let node = state.ui;
        for (let i = 0; i < parts.length; i++) {
            if (!node || typeof node !== "object" || !(parts[i] in node)) return undefined;
            node = node[parts[i]];
        }
        return node;
    }

    function uiText(key, vars) {
        let text = uiValue(key);
        if (typeof text !== "string") return key;
        if (vars) {
            Object.keys(vars).forEach(function (name) {
                text = text.split("{" + name + "}").join(String(vars[name]));
            });
        }
        return text;
    }

    function uiPlural(key, count) {
        const forms = uiValue(key);
        if (forms && typeof forms === "object") {
            return count === 1 ? (forms.one || forms.other || key) : (forms.other || forms.one || key);
        }
        return typeof forms === "string" ? forms : key;
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function applyI18n(root) {
        const scope = root || document;
        if (!scope.querySelectorAll) return;
        scope.querySelectorAll("[data-i18n]").forEach(function (el) {
            el.textContent = uiText(el.getAttribute("data-i18n"));
        });
        scope.querySelectorAll("[data-i18n-title]").forEach(function (el) {
            el.setAttribute("data-tooltip", uiText(el.getAttribute("data-i18n-title")));
            el.removeAttribute("title");
        });
        scope.querySelectorAll("[data-i18n-aria-label]").forEach(function (el) {
            el.setAttribute("aria-label", uiText(el.getAttribute("data-i18n-aria-label")));
        });
    }

    function loadUi(lang) {
        const normalized = lang === "EN" ? "EN" : "ES";
        return $.getJSON("json/idiomas/" + normalized + "/ui.json")
            .done(function (data) {
                state.ui = data || {};
                document.documentElement.lang = normalized === "EN" ? "en" : "es";
                applyI18n(document);
            })
            .fail(function () {
                console.warn("No se pudo cargar ui.json (" + normalized + ")");
            });
    }

    function catLabel(cat) {
        const label = uiValue("category." + cat);
        return typeof label === "string" ? label : cat;
    }

    // ---------- Tooltip personalizado ----------
    const TOOLTIP_DELAY = 300;
    let tooltipTimer = null;
    let tooltipTarget = null;

    function normalizeTooltips(root) {
        if (!root) return;
        if (root.nodeType === 1 && root.hasAttribute && root.hasAttribute("title")) {
            const own = root.getAttribute("title");
            if (own) root.setAttribute("data-tooltip", own);
            root.removeAttribute("title");
        }
        if (root.querySelectorAll) {
            const els = root.querySelectorAll("[title]");
            for (let i = 0; i < els.length; i++) {
                const el = els[i];
                const text = el.getAttribute("title");
                if (text) el.setAttribute("data-tooltip", text);
                el.removeAttribute("title");
            }
        }
    }

    function tooltipTargetOf(node) {
        if (!node || node.nodeType !== 1 || !node.closest) return null;
        return node.closest("[data-tooltip]");
    }

    function hideTooltip() {
        if (tooltipTimer) {
            clearTimeout(tooltipTimer);
            tooltipTimer = null;
        }
        tooltipTarget = null;
        const tip = document.getElementById("dco-tooltip");
        if (tip) {
            tip.classList.remove("is-visible");
            tip.setAttribute("aria-hidden", "true");
        }
    }

    function placeTooltip(el) {
        const tip = document.getElementById("dco-tooltip");
        if (!tip || !el) return;
        const text = el.getAttribute("data-tooltip") || "";
        if (!text) return;
        tip.textContent = text;
        tip.classList.toggle("is-rich", text.indexOf("\n") !== -1);
        tip.classList.add("is-visible");
        tip.setAttribute("aria-hidden", "false");
        const r = el.getBoundingClientRect();
        const tw = tip.offsetWidth;
        const th = tip.offsetHeight;
        const margin = 8;
        let left = r.left + (r.width - tw) / 2;
        left = Math.max(margin, Math.min(left, window.innerWidth - tw - margin));
        let top = r.top - th - margin;
        let placement = "top";
        if (top < margin) {
            top = r.bottom + margin;
            placement = "bottom";
        }
        top = Math.max(margin, Math.min(top, window.innerHeight - th - margin));
        tip.setAttribute("data-placement", placement);
        tip.style.left = Math.round(left) + "px";
        tip.style.top = Math.round(top) + "px";
    }

    function queueTooltip(el) {
        if (!el) return;
        if (tooltipTimer) clearTimeout(tooltipTimer);
        tooltipTarget = el;
        tooltipTimer = setTimeout(function () {
            tooltipTimer = null;
            if (!el.isConnected) { hideTooltip(); return; }
            placeTooltip(el);
        }, TOOLTIP_DELAY);
    }

    function bindTooltipEvents() {
        normalizeTooltips(document);
        const observer = new MutationObserver(function (muts) {
            for (let i = 0; i < muts.length; i++) {
                const m = muts[i];
                if (m.type === "attributes") {
                    if (m.target && m.target.getAttribute && m.target.getAttribute("title")) {
                        normalizeTooltips(m.target);
                    }
                } else if (m.type === "childList") {
                    for (let j = 0; j < m.addedNodes.length; j++) {
                        normalizeTooltips(m.addedNodes[j]);
                    }
                }
            }
        });
        observer.observe(document.body, { attributes: true, attributeFilter: ["title"], childList: true, subtree: true });

        document.addEventListener("mouseover", function (e) {
            const tip = document.getElementById("dco-tooltip");
            if (tip && (e.target === tip || tip.contains(e.target))) return;
            let el = tooltipTargetOf(e.target);
            if (!el && e.target && e.target.closest) {
                const withTitle = e.target.closest("[title]");
                if (withTitle) {
                    normalizeTooltips(withTitle);
                    el = withTitle;
                }
            }
            if (!el) {
                if (tooltipTarget) hideTooltip();
                return;
            }
            if (el === tooltipTarget) return;
            queueTooltip(el);
        });

        document.addEventListener("mouseout", function (e) {
            const tip = document.getElementById("dco-tooltip");
            if (tip && e.relatedTarget && (e.relatedTarget === tip || tip.contains(e.relatedTarget))) return;
            const from = tooltipTargetOf(e.target);
            const to = tooltipTargetOf(e.relatedTarget);
            if (from && from !== to) hideTooltip();
        });

        document.addEventListener("focusin", function (e) {
            const el = tooltipTargetOf(e.target);
            if (el) queueTooltip(el);
        });

        document.addEventListener("focusout", hideTooltip);
        window.addEventListener("scroll", hideTooltip, true);
        window.addEventListener("resize", hideTooltip);
        document.addEventListener("mousedown", function (e) {
            const tip = document.getElementById("dco-tooltip");
            if (tip && (e.target === tip || tip.contains(e.target))) return;
            hideTooltip();
        }, true);
        const tipEl = document.getElementById("dco-tooltip");
        if (tipEl) {
            tipEl.addEventListener("click", hideTooltip);
        }
    }

    function preloadImages() {
        const paths = [];
        const seen = {};
        UI_ASSET_PATHS.forEach(function (p) {
            if (p && !seen[p]) { seen[p] = true; paths.push(p); }
        });
        const jobs = paths.map(function (path) {
            return fetch(path)
                .then(function (res) {
                    if (!res.ok) throw new Error(String(res.status));
                    return res.blob();
                })
                .then(function (blob) {
                    blobUrls[path] = URL.createObjectURL(blob);
                })
                .catch(function () {
                    // fallback: se usa la ruta original
                    blobUrls[path] = path;
                });
        });
        return Promise.all(jobs).then(function () {
            Object.keys(INPUT_ICON_PATHS).forEach(function (code) {
                INPUT_ICONS[code] = assetUrl(INPUT_ICON_PATHS[code]);
            });
            // CSS variables / backgrounds que usan assets
            try {
                const root = document.documentElement;
                root.style.setProperty("--ui-check", "url(" + JSON.stringify(assetUrl("img/ui/checkbox/ui_check.png")).slice(1, -1) + ")");
                root.style.setProperty("--ui-check-on", "url(" + JSON.stringify(assetUrl("img/ui/checkbox/ui_check_on.png")).slice(1, -1) + ")");
                root.style.setProperty("--ui-flecha", "url(" + JSON.stringify(assetUrl("img/ui/flechas/ver.png")).slice(1, -1) + ")");
                root.style.setProperty("--ui-flecha-sel", "url(" + JSON.stringify(assetUrl("img/ui/flechas/ver_sel.png")).slice(1, -1) + ")");
                root.style.setProperty("--ui-lat", "url(" + JSON.stringify(assetUrl("img/ui/input/lat.png")).slice(1, -1) + ")");
                root.style.setProperty("--ui-mid", "url(" + JSON.stringify(assetUrl("img/ui/input/mid.png")).slice(1, -1) + ")");
            } catch (err) { /* ignore */ }
        });
    }

    function setLoadBusy(busy) {
        const $form = $("#load-form");
        if (busy) {
            $form.addClass("is-busy");
            $("#file-options, #btn-omitir, #default-list .btn-default-opt").prop("disabled", true);
            $("#load-status").text(uiText("load.processing"));
        } else {
            $form.removeClass("is-busy");
            $("#file-options, #btn-omitir, #default-list .btn-default-opt").prop("disabled", false);
        }
    }

    function goBackToLoad() {
        // Descarta la configuración actual y vuelve al form de carga
        state.options = null;
        state.tempModes = {};
        state.legacyKeyboard = false;
        state.pendingAssign = null;
        state.capturedCode = null;
        closeOptionsPanel();
        hideTooltip();
        $("#acciones-list").empty();
        $("#app").addClass("hidden");
        $("#bottom-bar").addClass("hidden");
        $("#btn-save").addClass("hidden");
        $("#load-form").removeClass("hidden is-busy");
        $("#file-options").prop("disabled", false).val("");
        $("#btn-omitir").prop("disabled", false);
        $("#default-list .btn-default-opt").prop("disabled", false);
        $("#load-status").text("");
        // No mostrar el picker hasta Omitir de nuevo (queda como estaba)
        toast(uiText("toast.discarded"));
    }

    // ---------- Panel de opciones de la barra inferior ----------

    function openOptionsPanel() {
        $("#options-panel").addClass("is-open");
        $("#btn-options").attr("aria-expanded", "true");
    }

    function closeOptionsPanel() {
        const $p = $("#options-panel");
        if (!$p.hasClass("is-open")) return;
        $p.removeClass("is-open");
        $("#btn-options").attr("aria-expanded", "false");
    }

    function toggleOptionsPanel() {
        if ($("#options-panel").hasClass("is-open")) {
            closeOptionsPanel();
        } else {
            openOptionsPanel();
        }
    }

    function keyLabel(code) {
        if (code === null || code === undefined || code === "") return "";
        const s = String(code);
        const localized = uiValue("key." + s);
        if (typeof localized === "string" && localized) return localized;
        return state.keyCodes[s] || state.keyCodesBase[s] || ("#" + s);
    }

    /** Mapa mínimo e.code → keyCode cuando keyCode viene vacío en keyup. */
    const CODE_TO_KEYCODE = {
        Backspace: 8, Tab: 9, Enter: 13, ShiftLeft: 16, ShiftRight: 16,
        ControlLeft: 17, ControlRight: 17, AltLeft: 18, AltRight: 18,
        Pause: 19, CapsLock: 20, Escape: 27, Space: 32, PageUp: 33, PageDown: 34,
        End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
        Insert: 45, Delete: 46,
        MetaLeft: 91, MetaRight: 92, ContextMenu: 93,
        Numpad0: 96, Numpad1: 97, Numpad2: 98, Numpad3: 99, Numpad4: 100,
        Numpad5: 101, Numpad6: 102, Numpad7: 103, Numpad8: 104, Numpad9: 105,
        NumpadMultiply: 106, NumpadAdd: 107, NumpadSubtract: 109, NumpadDecimal: 110, NumpadDivide: 111,
        F1: 112, F2: 113, F3: 114, F4: 115, F5: 116, F6: 117, F7: 118, F8: 119,
        F9: 120, F10: 121, F11: 122, F12: 123,
        Semicolon: 186, Equal: 187, Comma: 188, Minus: 189, Period: 190, Slash: 191,
        Backquote: 192, BracketLeft: 219, Backslash: 220, BracketRight: 221, Quote: 222
    };

    /** Resuelve código numérico + etiqueta a partir de KeyboardEvent (incluye L/R). */
    function resolveKeyboardInput(e) {
        let code = e.keyCode || e.which || 0;
        if (!code && e.code) {
            if (CODE_TO_KEYCODE[e.code] != null) {
                code = CODE_TO_KEYCODE[e.code];
            } else if (/^Key[A-Z]$/.test(e.code)) {
                code = e.code.charCodeAt(3);
            } else if (/^Digit[0-9]$/.test(e.code)) {
                code = 48 + (e.code.charCodeAt(5) - 48);
            }
        }
        if (!code) return null;
        if (e.code && CODE_LR[e.code]) {
            return { code: code, label: CODE_LR[e.code] };
        }
        const loc = e.location;
        let label = keyLabel(code);
        if (loc === 1 || loc === 2) {
            const side = loc === 1 ? "L_" : "R_";
            if (code === 16) label = side + "SHIFT";
            else if (code === 17) label = side + "CONTROL";
            else if (code === 18) label = side + "ALT";
            else if (code === 91 || code === 92 || code === 224) label = side + "META";
        }
        return { code: code, label: label || ("#" + code) };
    }

    function resolveMouseInput(e) {
        // Traduce botón del navegador → código de configuración del juego
        const btn = e.button;
        if (btn < 0 || btn > 4) return null;
        if (MOUSE_BTN_TO_CODE[btn] === undefined) return null;
        const code = MOUSE_BTN_TO_CODE[btn];
        return { code: code, label: keyLabel(code) };
    }

    function countAssigns($accion) {
        return $accion.find(".accion-asignaciones > div[data-key]").length;
    }

    function nextFreeIndice(bindingArr) {
        const arr = bindingArr || [];
        for (let i = 0; i < MAX_ASSIGNS; i++) {
            if (arr[i] === null || arr[i] === undefined) return i;
        }
        // si todos ocupados pero length < MAX, usar length
        if (arr.length < MAX_ASSIGNS) return arr.length;
        return -1;
    }

    function updateAddButton($accion) {
        // El + vive en .accion-info (esquina sup-der), no junto a las teclas
        // const $info = $accion.find(".accion-info");
        // $info.find(".btn-add-assign").remove();
        // ahora está en .accion-asignaciones
        const $accion_asignaciones = $accion.find(".accion-asignaciones");
        $accion_asignaciones.find(".btn-add-assign").remove();
        if (countAssigns($accion) < MAX_ASSIGNS) {
            $accion_asignaciones.append(
                $("<button type='button'>")
                    .addClass("btn-add-assign")
                    .attr("data-tooltip", uiText("action.addAssignment"))
                    .text("+")
            );
        }
    }

    function detectRegion() {
        const rawList = (navigator.languages && navigator.languages.length)
            ? navigator.languages
            : [navigator.language || navigator.userLanguage || "en-US"];
        const LATAM = {
            mx: 1, ar: 1, cl: 1, co: 1, pe: 1, uy: 1, ve: 1, ec: 1, bo: 1, py: 1,
            cr: 1, pa: 1, gt: 1, hn: 1, sv: 1, ni: 1, do: 1, pr: 1, cu: 1, "419": 1
        };
        for (let i = 0; i < rawList.length; i++) {
            const l = String(rawList[i] || "").toLowerCase().replace(/_/g, "-");
            if (!l) continue;
            const parts = l.split("-");
            const primary = parts[0];
            const region = parts[1] || "";
            if (primary === "es") {
                if (region === "es") return "ES_ES";
                if (!region || LATAM[region]) return "ES_LAT";
                // otras ES_* sin override propio → ES_ES
                return "ES_ES";
            }
            if (primary === "en") {
                if (region === "gb" || region === "uk") return "EN_UK";
                return "EN_US";
            }
        }
        return null;
    }

    function normalizeRegion(region) {
        if (!region) return "EN_US";
        const r = String(region).toUpperCase().replace(/-/g, "_");
        if (r === "EN_US" || r === "EN_UK" || r === "ES_LAT" || r === "ES_ES") return r;
        if (r.indexOf("ES") === 0) return "ES_ES";
        if (r.indexOf("EN") === 0) return "EN_US";
        return "EN_US";
    }

    function detectLanguage() {
        // Idioma de UI: tag primario del navegador (independiente del layout de teclado)
        const rawList = (navigator.languages && navigator.languages.length)
            ? navigator.languages
            : [navigator.language || navigator.userLanguage || "en"];
        for (let i = 0; i < rawList.length; i++) {
            const primary = String(rawList[i] || "").toLowerCase().split(/[-_]/)[0];
            if (primary === "es") return "ES";
            if (primary === "en") return "EN";
        }
        const r = state.region || detectRegion() || "EN_US";
        return String(r).indexOf("ES") === 0 ? "ES" : "EN";
    }

    function videoPath(cat, accionId) {
        const q = state.quality || "lq";
        const c = cat || "extra";
        const a = accionId || "unknown";
        return "mp4/" + q + "/" + c + "/" + a + ".mp4";
    }

    function resolveBuildFromDate(dateStr) {
        const list = state.depotHistory || [];
        if (!dateStr || !list.length) return null;
        const optTime = Date.parse(dateStr);
        if (isNaN(optTime)) return null;
        // Lista asumida de más reciente a más antigua
        let best = null;
        for (let i = 0; i < list.length; i++) {
            const d = list[i];
            const t = Date.parse(d.date);
            if (isNaN(t)) continue;
            if (t <= optTime) {
                best = d;
                break;
            }
            // mientras sea más reciente que la option, seguir; guardar último visto como candidato si no hay menor
            best = d;
        }
        // Recorrer desde el más reciente: el primero con date <= option date es el origen
        best = null;
        for (let i = 0; i < list.length; i++) {
            const d = list[i];
            const t = Date.parse(d.date);
            if (isNaN(t)) continue;
            if (t <= optTime) {
                best = d;
                break;
            }
        }
        // Si la option es más nueva que todos, usar el más reciente
        if (!best && list.length) best = list[0];
        return best;
    }

    function firstBindingCode(accionKey) {
        const bindings = ensureModeBindings();
        if (!bindings || !bindings[accionKey]) return null;
        const arr = bindings[accionKey];
        for (let i = 0; i < arr.length; i++) {
            if (arr[i] !== null && arr[i] !== undefined) return arr[i];
        }
        return null;
    }

    function buildKeyChip(code, mini) {
        if (code === null || code === undefined || code === "") return null;
        const n = Number(code);
        const iconPath = INPUT_ICON_PATHS[n];
        const icon = iconPath ? assetUrl(iconPath) : null;
        if (icon) {
            return $("<span>")
                .addClass(mini ? "key-chip key-chip-mini" : "key-chip")
                .attr("title", keyLabel(code))
                .append($("<img>").attr("src", icon).attr("alt", keyLabel(code)));
        }
        const $span = $("<span>")
            .addClass(mini ? "key-chip key-chip-mini key-chip-text" : "asignacion-texto")
            .attr("title", keyLabel(code));
        if (mini) {
            $span.text(keyLabel(code));
        } else {
            $span.text(keyLabel(code));
        }
        return $span;
    }

    function monthsDaysAgo(dateStr) {
        if (!dateStr) return "";
        const d = new Date(dateStr + (String(dateStr).length <= 10 ? "T00:00:00" : ""));
        if (isNaN(d.getTime())) return "";
        const now = new Date();
        let years = now.getFullYear() - d.getFullYear();
        let months = now.getMonth() - d.getMonth();
        let days = now.getDate() - d.getDate();
        if (days < 0) {
            months -= 1;
            const prev = new Date(now.getFullYear(), now.getMonth(), 0);
            days += prev.getDate();
        }
        if (months < 0) {
            years -= 1;
            months += 12;
        }
        if (years < 0) return uiText("time.future");
        const parts = [];
        if (years > 0) parts.push(years + " " + uiPlural("time.year", years));
        if (months > 0) parts.push(months + " " + uiPlural("time.month", months));
        if (days > 0 || parts.length === 0) parts.push(days + " " + uiPlural("time.day", days));
        return uiText("time.ago", { value: parts.join(" ") });
    }

    // ---------- Carga de JSON ampliables ----------

    function loadKeyCodesForRegion(region) {
        let normalized = normalizeRegion(region);
        if (region && normalized !== String(region).toUpperCase()) {
            toast(uiText("toast.regionUnavailable", { region: region, normalized: normalized }), "warn");
        }
        state.region = normalized;
        state.keyCodes = $.extend({}, state.keyCodesBase);
        const dfd = $.Deferred();
        function applyOverride(override) {
            if (override) $.extend(state.keyCodes, override);
            $("#region-select").val(state.region);
            refreshAllKeyLabels();
            dfd.resolve();
        }
        $.getJSON("json/key_codes/" + normalized + ".json")
            .done(function (override) { applyOverride(override); })
            .fail(function () {
                // ES_* sin archivo → intentar ES_ES
                if (normalized.indexOf("ES_") === 0 && normalized !== "ES_ES") {
                    $.getJSON("json/key_codes/ES_ES.json")
                        .done(function (override) {
                            state.region = "ES_ES";
                            toast(uiText("toast.keyCodesMissing", { region: normalized }), "warn");
                            applyOverride(override);
                        })
                        .fail(function () { applyOverride(null); });
                } else {
                    applyOverride(null);
                }
            });
        return dfd.promise();
    }

    function loadAccionesInfo(lang) {
        state.lang = lang === "EN" ? "EN" : "ES";
        $("#lang-select").val(state.lang);
        return $.getJSON("json/idiomas/" + state.lang + "/acciones_info.json")
            .done(function (data) {
                state.accionesInfo = data || {};
            })
            .fail(function () {
                state.accionesInfo = {};
                toast(uiText("toast.accionInfoLoadFailed", { lang: state.lang }), "warn");
            });
    }

    function refreshAllKeyLabels() {
        $("#acciones-list .dco-accion").each(function () {
            const $accion = $(this);
            const key = $accion.attr("data-accion");
            const bindings = ensureModeBindings();
            if (bindings && bindings[key]) {
                renderAsignaciones($accion, bindings[key]);
            }
            const variants = state.acciones[key];
            const idx = Number($accion.attr("data-variant-idx")) || 0;
            if (variants) applyVariantUi($accion, variants, idx);
        });
    }

    // ---------- Construcción de DOM de acciones ----------

    function getAccionInfo(id) {
        const info = (state.accionesInfo && state.accionesInfo[id]) || null;
        if (info) return info;
        return { titl: id, summ: id, desc: "" };
    }

    function formatAltTeclas(teclas) {
        if (!teclas || !teclas.length) return "";
        return teclas.map(function (t) {
            const info = getAccionInfo(t);
            return info.summ || info.titl || t;
        }).join(" + ");
    }

    function buildAccionElement(accionKey, variants) {
        const list = variants && variants.length ? variants : null;
        const first = list ? list[0] : null;
        const multi = !!(list && list.length > 1);
        const cat = first && first.cat ? first.cat : "extra";
        const accionId = first && first.accion ? first.accion : accionKey;
        // const loopAttr = multi ? "" : " loop";
        // es loop aunque sea multi.
        const loopAttr = " loop";
        const info = getAccionInfo(accionId);

        const carouselHtml = multi
            ? ('<div class="visor-carousel" hidden>' +
                '<button type="button" class="btn-carr-prev">‹</button>' +
                '<span class="carr-indicator">1 / ' + list.length + '</span>' +
                '<button type="button" class="btn-carr-next">›</button>' +
               '</div>')
            : "";

        // Un <video> por variante: cada uno conserva su propio buffer al cambiar
        // de diapositiva. La ruta se asigna de forma diferida al mostrarla.
        const videosHtml = list
            ? list.map(function (v, i) {
                const src = videoPath(v.cat || cat, v.accion || accionId);
                return '<video class="visor-video" data-variant="' + i + '"' +
                    ' data-src="' + escapeHtml(src) + '"' +
                    (i === 0 ? "" : " hidden") +
                    loopAttr + ' muted playsinline>' +
                    escapeHtml(uiText("action.videoUnsupported")) +
                "</video>";
            }).join("")
            : ('<video class="visor-video" data-variant="0"' + loopAttr + ' muted playsinline>' +
                escapeHtml(uiText("action.videoUnsupported")) +
               "</video>");

        const $el = $(
            '<div class="dco-accion" data-accion="' + accionKey + '" data-cat="' + cat + '" data-variant-idx="0">' +
                '<div class="accion-info">' +
                    '<div class="accion-titulo">' +
                        '<div class="btn-expandir"></div>' +
                        '<span class="accion-texto"></span>' +
                        '<span class="accion-badges"></span>' +
                    '</div>' +
                    '<div class="accion-visor">' +
                        '<div class="accion-meta">' +
                            '<p class="accion-desc"></p>' +
                            '<div class="accion-alt-keys"></div>' +
                        '</div>' + 
                        '<div class="visor-containr">' + 
                            videosHtml +
                        '</div>' + 
                        '<div class="spoiler-overlay" hidden>' +
                            '<button type="button" class="btn-reveal-spoiler" data-tooltip="' + escapeHtml(uiText("action.showSpoiler")) + '">' +
                                '<svg class="icon-spoiler" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">' +
                                    '<path fill="currentColor" d="M12 5c-5 0-9.3 3.1-11 7.5C2.7 16.9 7 20 12 20s9.3-3.1 11-7.5C21.3 8.1 17 5 12 5zm0 12.5c-2.8 0-5-2.2-5-5s2.2-5 5-5 5 2.2 5 5-2.2 5-5 5zm0-8a3 3 0 100 6 3 3 0 000-6z"/>' +
                                '</svg>' +
                                '<span>' + escapeHtml(uiText("badge.spoiler")) + '</span>' +
                            '</button>' +
                        '</div>' +
                        carouselHtml +
                    '</div>' +
                '</div>' +
                '<div class="accion-asignaciones"></div>' +
            '</div>'
        );

        $el.find(".accion-texto").text(info.titl || accionKey);
        $el.find(".accion-desc").text(info.desc || "");
        if (!list) {
            $el.addClass("accion-desconocida");
            $el.find(".accion-desc").text(uiText("action.unknown"));
            $el.find(".accion-badges").append(
                $('<span class="badge badge-desconocida">')
                    .text(uiText("action.unknown"))
                    .attr("data-tooltip", uiText("action.unknown"))
            );
        }
        applyVariantUi($el, list, 0);
        
        $el.find("span.alt-label").prepend(
            '<span class="accion-alt-info">' +
                '<img class="info-icon" src="' + assetUrl("img/ui/otro/ui_info.png") + '"' +
                    ' alt="' + escapeHtml(uiText("action.info")) + '"' +
                    ' data-tooltip="' + escapeHtml(uiText("action.altInfo")) + '">' +
            '</span>'
        )
        return $el;
    }

    function applyVariantUi($accion, variants, idx) {
        const list = variants && variants.length ? variants : null;
        if (!list) {
            $accion.find(".spoiler-overlay").attr("hidden", true);
            $accion.find(".accion-alt-info").removeClass("is-visible");
            $accion.removeClass("is-spoiler is-oculta has-alt-mode spoiler-revealed");
            return;
        }
        const i = Math.max(0, Math.min(idx, list.length - 1));
        const prevIdx = Number($accion.attr("data-variant-idx"));
        const v = list[i];
        const info = getAccionInfo(v.accion || $accion.attr("data-accion"));
        $accion.attr("data-variant-idx", i);
        if (v.cat) $accion.attr("data-cat", v.cat);
        $accion.find(".accion-texto").text(info.titl || v.accion || $accion.attr("data-accion"));
        $accion.find(".accion-desc").text(info.desc || "");

        const $badges = $accion.find(".accion-badges").empty();
        if (v.accionReasignable === false) {
            $badges.append(
                $('<span class="badge badge-oculta">')
                    .text(uiText("badge.hidden"))
                    .attr("data-tooltip", uiText("badge.hiddenTitle"))
            );
            $accion.addClass("is-oculta");
        } else {
            $accion.removeClass("is-oculta");
        }

        const $alt = $accion.find(".accion-alt-keys").empty();
        if (v.modoAlternativo) {
            $accion.addClass("has-alt-mode");
            const teclas = v.modoAlternativoTeclas || [];
            const altKey = v.modoAlternativoMantener ? "action.altKeysHold" : "action.altKeys";
            $alt.append($("<span class='alt-label'>").text(uiText(altKey) + ":"));
            const $chips = $("<span class='alt-chips'>");
            teclas.forEach(function (ak) {
                const code = firstBindingCode(ak);
                if (code !== null) {
                    $chips.append(buildKeyChip(code, true));
                } else {
                    $chips.append(
                        $("<span class='key-chip key-chip-mini key-chip-text'>")
                            .text(getAccionInfo(ak).summ || ak)
                            .attr("title", ak)
                    );
                }
            });
            $alt.append($chips);
            $badges.append(
                $('<span class="badge badge-alt">')
                    .text(uiText("badge.alt"))
                    .attr("data-tooltip", uiText("action.altBadgeTitle"))
            );
        } else {
            $accion.removeClass("has-alt-mode");
        }

        const $overlay = $accion.find(".spoiler-overlay");
        if (v.spoiler) {
            $accion.addClass("is-spoiler");
            const accionKey = v.accion || $accion.attr("data-accion");
            const spoilerLabel = uiValue("spoiler." + accionKey);
            const tip = spoilerLabel || v.spoilerLargo || uiText("action.showSpoiler");
            $overlay.find(".btn-reveal-spoiler").attr("data-tooltip", tip);
            $badges.append(
                $('<span class="badge badge-spoiler">')
                    .text(uiText("badge.spoiler"))
                    .attr("data-tooltip", spoilerLabel || v.spoilerLargo || uiText("badge.spoilerTitle"))
            );
            const revealed = $accion.data("spoiler-revealed-" + i);
            if (revealed) {
                $accion.addClass("spoiler-revealed");
                $overlay.attr("hidden", true);
            } else {
                $accion.removeClass("spoiler-revealed");
                $overlay.removeAttr("hidden");
            }
        } else {
            $accion.removeClass("is-spoiler spoiler-revealed");
            $overlay.attr("hidden", true);
        }

        const $carr = $accion.find(".visor-carousel");
        if ($carr.length) {
            $carr.find(".carr-indicator").text((i + 1) + " / " + list.length);
        }
        // Varias definiciones → carousel (is-multi)
        if (list.length > 1) {
            $accion.addClass("is-multi");
        } else {
            $accion.removeClass("is-multi");
        }
        // Aviso solo para teclas alternativas
        $accion.find(".accion-alt-info").toggleClass("is-visible", !!v.modoAlternativo);

        const $videos = $accion.find(".visor-video");
        $videos.each(function (j) {
            const active = j === i;
            if (!active) {
                try { this.pause(); } catch (err) {}
            }
            this.hidden = !active;
        });
        const $video = $videos.eq(i);
        if ($video.length) {
            $video.attr("data-indice", i).attr("data-indice-maximo", String(list.length - 1));
            if (prevIdx !== i) {
                // Al cambiar de diapositiva se reproduce desde el inicio, igual
                // que antes, pero reutilizando el buffer ya cargado.
                try { $video.get(0).currentTime = 0; } catch (err) {}
            }
            // La ruta se asigna sólo la primera vez que se muestra la variante;
            // al volver a ella se reutiliza el mismo elemento y su buffer.
            if ($accion.hasClass("expandido")) {
                const video = loadVideoIfNeeded($video.get(0));
                if (video && !($accion.hasClass("is-spoiler") && !$accion.hasClass("spoiler-revealed"))) {
                    video.play().catch(function () {});
                }
            }
        }
    }

    function setVariantIndex($accion, nextIdx) {
        const key = $accion.attr("data-accion");
        const variants = state.acciones[key];
        if (!variants || variants.length <= 1) return;
        const max = variants.length - 1;
        let i = nextIdx;
        if (i < 0) i = max;
        if (i > max) i = 0;
        applyVariantUi($accion, variants, i);
    }

    function renderAsignaciones($accion, bindingArr) {
        const $box = $accion.find(".accion-asignaciones").empty();
        if (bindingArr && bindingArr.length) {
            bindingArr.forEach(function (code, indice) {
                if (code === null || code === undefined) return;
                const $div = $("<div>")
                    .attr("data-indice", indice)
                    .attr("data-key", code)
                    .addClass("asignacion-slot");
                const n = Number(code);
                const iconPath = INPUT_ICON_PATHS[n];
                const icon = iconPath ? assetUrl(iconPath) : null;
                let $visual;
                if (icon) {
                    $visual = $("<span>").addClass("asignacion-texto asignacion-icon")
                        .attr("title", keyLabel(code))
                        .append($("<img>").attr("src", icon).attr("alt", keyLabel(code)));
                } else {
                    $visual = $("<span>").addClass("asignacion-texto").text(keyLabel(code));
                }
                $("<button type='button'>")
                    .addClass("btn-remove-assign")
                    .attr("data-tooltip", uiText("action.removeAssignment"))
                    .text("×")
                    .appendTo($visual);
                $visual.appendTo($div);
                $box.append($div);
            });
        }
        updateAddButton($accion);
    }

    function ensureModeBindings() {
        if (!state.options) return null;
        if (state.legacyKeyboard) {
            if (!state.options.keyboard) state.options.keyboard = {};
            return state.options.keyboard;
        }
        if (!state.options[state.mode]) {
            state.options[state.mode] = {};
        }
        return state.options[state.mode];
    }

    function getAccionCat(key, variants) {
        if (variants && variants.length && variants[0].cat) return variants[0].cat;
        return "extra";
    }

    function sortedAccionKeys(known) {
        const keys = Object.keys(known);
        keys.sort(function (a, b) {
            const ca = getAccionCat(a, known[a]);
            const cb = getAccionCat(b, known[b]);
            const ia = CAT_ORDER.indexOf(ca);
            const ib = CAT_ORDER.indexOf(cb);
            const oa = ia < 0 ? 999 : ia;
            const ob = ib < 0 ? 999 : ib;
            if (oa !== ob) return oa - ob;
            if (ca !== cb) return ca < cb ? -1 : 1;
            return a < b ? -1 : (a > b ? 1 : 0);
        });
        return keys;
    }

    function makeCatGroup(cat, expanded) {
        const isOpen = !!expanded;
        const $g = $('<section class="cat-group" data-cat="' + cat + '">');
        const $h = $('<button type="button" class="cat-group-header">')
            .html('<span class="cat-chevron"></span><span class="cat-name"></span>')
            .attr("data-collapsed", isOpen ? "false" : "true");
        $h.find(".cat-chevron").text(isOpen ? "▾" : "▸");
        $h.find(".cat-name").text(catLabel(cat));
        const $body = $('<div class="cat-group-body">');
        if (!isOpen) $body.addClass("collapsed");
        $g.append($h).append($body);
        return $g;
    }

    function populateAllAcciones() {
        const $list = $("#acciones-list").empty();
        const bindings = ensureModeBindings() || {};
        const known = state.acciones || {};
        const seen = {};
        const group = state.groupByCat;

        const keys = sortedAccionKeys(known);
        let currentCat = null;
        let $groupBody = null;

        keys.forEach(function (key) {
            seen[key] = true;
            const cat = getAccionCat(key, known[key]);
            if (group) {
                if (cat !== currentCat) {
                    currentCat = cat;
                    const isFirst = $list.children(".cat-group").length === 0;
                    const $g = makeCatGroup(cat, isFirst);
                    $groupBody = $g.children(".cat-group-body");
                    $list.append($g);
                }
            } else {
                $groupBody = $list;
            }
            const $el = buildAccionElement(key, known[key]);
            renderAsignaciones($el, bindings[key]);
            $groupBody.append($el);
        });

        Object.keys(bindings).forEach(function (key) {
            if (seen[key]) return;
            toast(uiText("toast.unknownAction", { key: key }), "warn");
            const $el = buildAccionElement(key, null);
            renderAsignaciones($el, bindings[key]);
            if (group) {
                // Las acciones desconocidas siempre viven en la categoría EXTRA
                let $extra = $list.children('.cat-group[data-cat="extra"]').children(".cat-group-body");
                if (!$extra.length) {
                    const $g = makeCatGroup("extra", $list.children(".cat-group").length === 0);
                    $extra = $g.children(".cat-group-body");
                    $list.append($g);
                }
                $extra.append($el);
            } else {
                $list.append($el);
            }
        });
        applySplitLayout();
        loadExpandedGroupVideos();
    }

    // ---------- Expand / video ----------

    function collapseAll() {
        $("#acciones-list .dco-accion")
            .removeClass("expandido")
            .removeAttr("data-exp-original")
            .css("min-height", "");
        $("#acciones-list .visor-carousel").attr("hidden", true);
        $("#acciones-list .visor-video").each(function () {
            try { this.pause(); } catch (err) {}
        });
    }

    function peersAtSameRow($origin) {
        if (!$origin || !$origin.length) return $();
        const top = $origin[0].getBoundingClientRect().top;
        const tol = 10;
        return $("#acciones-list .dco-accion").filter(function () {
            return Math.abs(this.getBoundingClientRect().top - top) <= tol;
        });
    }

    function getActiveVideo($accion) {
        const $videos = $accion.find(".visor-video");
        if (!$videos.length) return null;
        const idx = Number($accion.attr("data-variant-idx")) || 0;
        return $videos.eq(idx).get(0) || $videos.get(0);
    }

    function loadVideoIfNeeded(video) {
        if (!video) return null;
        const src = video.getAttribute("data-src") || "";
        if (!src) return null;
        if (video.getAttribute("src") !== src) {
            video.src = src;
        } else if (video.error) {
            // Si falló antes (por ejemplo, sin conexión), load() reintenta la carga.
            video.load();
        }
        return video;
    }

    function ensureVideoSrc($accion) {
        return loadVideoIfNeeded(getActiveVideo($accion));
    }

    function loadGroupVideos($group) {
        if (!$group || !$group.length) return;
        $group.find(".dco-accion").each(function () {
            ensureVideoSrc($(this));
        });
    }

    /** Carga los videos de las categorías que ya están expandidas (la primera al iniciar). */
    function loadExpandedGroupVideos() {
        if (!state.groupByCat) return;
        $("#acciones-list .cat-group").each(function () {
            const $g = $(this);
            const $body = $g.children(".cat-group-body");
            if (!$body.hasClass("collapsed")) loadGroupVideos($g);
        });
    }

    /** Sin agrupar: carga el actual + N anteriores/posteriores según split. */
    function loadNeighborVideos($origin) {
        if (!$origin || !$origin.length) return;
        const $all = $("#acciones-list .dco-accion");
        const idx = $all.index($origin);
        if (idx < 0) return;
        const span = Math.max(1, getEffectiveSplit());
        const start = Math.max(0, idx - span);
        const end = Math.min($all.length, idx + span + 1);
        $all.slice(start, end).each(function () {
            ensureVideoSrc($(this));
        });
    }

    function expandAccionMedia($accion) {
        const variants = state.acciones[$accion.attr("data-accion")];
        if (variants && variants.length > 1) {
            $accion.find(".visor-carousel").removeAttr("hidden");
        }
        const video = ensureVideoSrc($accion);
        const blocked = $accion.hasClass("is-spoiler") && !$accion.hasClass("spoiler-revealed");
        if (video && !blocked) {
            video.play().catch(function () {});
        }
    }

    function equalizeExpandedRowHeights($origin) {
        const $peers = peersAtSameRow($origin).filter(".expandido");
        $peers.css("min-height", "");
        if ($peers.length < 2) return;
        // Si hay multi en la fila, igualar altos de todos los expandido
        if (!$peers.filter(".is-multi").length && !$origin.hasClass("is-multi")) return;
        // reflow
        let maxH = 0;
        $peers.each(function () {
            maxH = Math.max(maxH, this.offsetHeight);
        });
        if (maxH > 0) {
            $peers.each(function () {
                this.style.minHeight = maxH + "px";
            });
        }
    }

    function expandRowFrom($origin) {
        collapseAll();
        $origin.attr("data-exp-original", "1");
        if (!state.groupByCat) {
            loadNeighborVideos($origin);
        }
        peersAtSameRow($origin).each(function () {
            const $a = $(this);
            $a.addClass("expandido");
            expandAccionMedia($a);
        });
        // tras layout de expandidos (videos/carousel)
        requestAnimationFrame(function () {
            equalizeExpandedRowHeights($origin);
        });
    }

    function onExpandClick(e) {
        if ($(e.target).closest(".visor-carousel, .spoiler-overlay, .btn-reveal-spoiler, .btn-remove-assign, .btn-add-assign, .asignacion-texto").length) {
            return;
        }
        const $accion = $(e.currentTarget).closest(".dco-accion");
        if (!$accion.length) return;
        if ($accion.hasClass("expandido")) {
            collapseAll();
        } else {
            expandRowFrom($accion);
        }
    }

    function getMaxSplitAllowed() {
        return state.compactMode ? 5 : 3;
    }

    function getEffectiveSplit() {
        const maxPref = getMaxSplitAllowed();
        let desired = Math.max(1, Math.min(maxPref, Number(state.splitCount) || 1));
        const w = window.innerWidth || document.documentElement.clientWidth || 0;
        // Pantalla chica: sin split (como pedía el resize)
        if (w < 720) return 1;
        if (w < 960 && desired > 2) return 2;
        if (w < 1200 && desired > 3) return 3;
        return desired;
    }

    /** Con layout-split, cat-group-body usa display:contents y .collapsed no oculta hijos. */
    function applyCategoryCollapseVisibility() {
        $("#acciones-list .cat-group").each(function () {
            const $g = $(this);
            const $body = $g.children(".cat-group-body");
            const collapsed = $body.hasClass("collapsed") || $g.find("> .cat-group-header").attr("data-collapsed") === "true";
            $body.find("> .dco-accion").each(function () {
                if (collapsed) {
                    this.setAttribute("hidden", "hidden");
                    this.style.display = "none";
                } else {
                    this.removeAttribute("hidden");
                    this.style.display = "";
                }
            });
        });
    }

    /**
     * Split tipo glitch-vhs: grid en #acciones-list + display:contents en categorías.
     * Columnas vía style.gridTemplateColumns (JS), no calc en CSS.
     */
    function applySplitLayout() {
        const maxPref = getMaxSplitAllowed();
        state.splitCount = Math.max(1, Math.min(maxPref, Number(state.splitCount) || 1));
        const n = getEffectiveSplit();
        const $list = $("#acciones-list");

        // limpiar estilos inline previos de ítems
        $list.find(".dco-accion").each(function () {
            this.style.flex = "";
            this.style.width = "";
            this.style.maxWidth = "";
        });

        if (n <= 1) {
            $list.removeClass("layout-split");
            $list.css("grid-template-columns", "");
            $list.css("display", "");
        } else {
            $list.addClass("layout-split");
            $list.css({
                display: "grid",
                gridTemplateColumns: "repeat(" + n + ", 1fr)"
            });
        }
        $("#split-select").val(String(state.splitCount));
        applyCategoryCollapseVisibility();
    }

    function rebuildSplitSelectOptions() {
        const max = getMaxSplitAllowed();
        const $sel = $("#split-select").empty();
        for (let i = 1; i <= max; i++) {
            $sel.append($("<option>").val(String(i)).text(String(i)));
        }
        if (state.splitCount > max) state.splitCount = 3;
        $sel.val(String(state.splitCount));
    }

    function setCompactMode(on) {
        state.compactMode = !!on;
        $("body").toggleClass("is-compact", state.compactMode);
        $("#chk-compact").prop("checked", state.compactMode);
        rebuildSplitSelectOptions();
        if (!state.compactMode && state.splitCount > 3) state.splitCount = 3;
        applySplitLayout();
    }

    function onWindowResizeCollapse() {
        const $orig = $("#acciones-list .dco-accion[data-exp-original='1']");
        if (!$orig.length) {
            collapseAll();
            return;
        }
        $("#acciones-list .dco-accion").each(function () {
            const $a = $(this);
            if ($a.attr("data-exp-original") === "1") return;
            if ($a.hasClass("expandido")) {
                $a.removeClass("expandido");
                $a.find(".visor-carousel").attr("hidden", true);
                $a.find(".visor-video").each(function () {
                    try { this.pause(); } catch (err) {}
                });
            }
        });
    }


    function onVideoEnded(e) {
        const video = e.currentTarget;
        const $accion = $(video).closest(".dco-accion");
        if ($accion.find(".visor-carousel").length) {
            video.currentTime = 0;
            video.play().catch(function () {});
            return;
        }
        video.play().catch(function () {});
    }

    // ---------- Modal de asignación ----------

    function setCaptureArmed(armed) {
        state.captureHover = !!armed;
        $("#captured-key").toggleClass("is-hover", !!armed);
    }

    function isAssignModalOpen() {
        return !$("#key-modal").hasClass("hidden");
    }

    function focusCaptureZone() {
        const $zone = $("#captured-key");
        try { $zone[0].focus({ preventScroll: true }); } catch (err) { $zone.trigger("focus"); }
    }

    function openKeyModal(opts) {
        // opts: { $row, accion, indice, isNew }
        state.pendingAssign = opts;
        state.capturedCode = null;
        const $zone = $("#captured-key");
        if (document.activeElement === $zone[0]) {
            $zone[0].blur();
        }
        setCaptureArmed(false);
        $zone
            .text("—")
            .removeClass("is-shake")
            .attr("data-label", "");
        $("#btn-key-accept").prop("disabled", true);
        $("#key-modal").removeClass("hidden");
        // keydown para bloquear scroll; keyup teclado; mouseup botones; wheel para rueda
        window.addEventListener("keydown", onKeyDownScrollGuard, true);
        window.addEventListener("keyup", onKeyCapture, true);
        window.addEventListener("mouseup", onMouseCapture, true);
        window.addEventListener("mousedown", onMouseDownGuard, true);
        window.addEventListener("wheel", onWheelCapture, { capture: true, passive: false });
        // contextmenu: se mantiene un rato tras cerrar (quick-assign + click derecho)
        window.addEventListener("contextmenu", onContextMenuGuard, true);
        const quick = $("#chk-quick-assign").is(":checked");
        if (quick) {
            setTimeout(function () {
                if (!isAssignModalOpen()) return;
                focusCaptureZone();
                setCaptureArmed(true);
            }, 0);
        }
    }

    function closeKeyModal() {
        const $zone = $("#captured-key");
        $("#key-modal").addClass("hidden");
        window.removeEventListener("keydown", onKeyDownScrollGuard, true);
        window.removeEventListener("keyup", onKeyCapture, true);
        window.removeEventListener("mouseup", onMouseCapture, true);
        window.removeEventListener("mousedown", onMouseDownGuard, true);
        window.removeEventListener("wheel", onWheelCapture, true);
        // No quitar contextmenu de inmediato: el evento llega después del mouseup
        if (document.activeElement === $zone[0]) {
            $zone[0].blur();
        }
        state.pendingAssign = null;
        state.capturedCode = null;
        setCaptureArmed(false);
        $zone.removeClass("is-shake");
        // Retirar guard de contextmenu tras el ciclo de eventos del botón derecho
        setTimeout(function () {
            if (!isAssignModalOpen()) {
                window.removeEventListener("contextmenu", onContextMenuGuard, true);
            }
        }, 400);
    }

    function shakeCaptureZone() {
        const $z = $("#captured-key");
        $z.removeClass("is-shake");
        void $z[0].offsetWidth;
        $z.addClass("is-shake");
        setTimeout(function () { $z.removeClass("is-shake"); }, 420);
    }

    function acceptInput(resolved) {
        if (!resolved || !state.pendingAssign) return;
        state.capturedCode = resolved.code;
        $("#captured-key").text(resolved.label).attr("data-label", resolved.label);
        $("#btn-key-accept").prop("disabled", false);
        // Click derecho: marcar para bloquear contextmenu residual
        if (resolved.code === 1) {
            state.blockContextMenu = true;
            setTimeout(function () { state.blockContextMenu = false; }, 500);
        }
        if ($("#chk-quick-assign").is(":checked")) {
            applyCapturedKey();
        }
    }

    function isModalControlTarget(target) {
        return !!(target && target.closest && target.closest("#btn-key-cancel, #btn-key-accept, .quick-assign, .modal-actions"));
    }

    // Teclas que el navegador usa para desplazar la página. Se bloquean en
    // keydown (no en keyup) para que no hagan scroll mientras se capturan.
    const SCROLL_KEY_CODES = {
        32: true, // Espacio
        33: true, // Av Pág
        34: true, // Re Pág
        35: true, // Fin
        36: true, // Inicio
        37: true, // Flecha izquierda
        38: true, // Flecha arriba
        39: true, // Flecha derecha
        40: true  // Flecha abajo
    };

    function onKeyDownScrollGuard(e) {
        if (!isAssignModalOpen()) return;
        if (!SCROLL_KEY_CODES[e.keyCode || e.which]) return;
        const target = e.target;
        if (target && target.closest && target.closest("#btn-key-cancel, #btn-key-accept, .modal-actions")) return;
        const zone = document.getElementById("captured-key");
        const inZone = !!(target && (target === zone || (target.closest && target.closest("#captured-key"))));
        if (!inZone && !state.captureHover) return;
        e.preventDefault();
        e.stopPropagation();
    }

    function onKeyCapture(e) {
        if (!isAssignModalOpen()) return;
        const target = e.target;
        // Los botones del modal conservan su comportamiento de teclado.
        if (target && target.closest && target.closest("#btn-key-cancel, #btn-key-accept, .modal-actions")) return;
        // Si la zona está armada (hover/foco), la tecla le pertenece aunque el
        // checkbox de asignaciones rápidas siga en foco.
        if (!state.captureHover && target && target.closest && target.closest(".quick-assign")) return;
        // Ignorar teclas modificadoras solas si se desea; se permiten para asignar
        e.preventDefault();
        e.stopPropagation();
        if (!state.captureHover) {
            shakeCaptureZone();
            return;
        }
        const resolved = resolveKeyboardInput(e);
        if (resolved) acceptInput(resolved);
    }

    function onMouseDownGuard(e) {
        if (!isAssignModalOpen() && !state.blockContextMenu) return;
        // Botón central: evita que el navegador inicie el modo autoscroll.
        if (e.button === 1 || e.button === 2) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    function onContextMenuGuard(e) {
        if (!isAssignModalOpen() && !state.blockContextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        return false;
    }

    function onMouseCapture(e) {
        if (!isAssignModalOpen()) return;
        if (isModalControlTarget(e.target)) return;
        const inZone = !!(e.target && e.target.closest && e.target.closest("#captured-key"));
        if (e.button === 2) {
            e.preventDefault();
            e.stopPropagation();
            state.blockContextMenu = true;
            setTimeout(function () { state.blockContextMenu = false; }, 500);
        }
        if (!state.captureHover) {
            if (inZone) {
                setCaptureArmed(true);
            } else {
                return;
            }
        }
        if (e.button !== 2) {
            e.preventDefault();
            e.stopPropagation();
        }
        const resolved = resolveMouseInput(e);
        if (resolved) acceptInput(resolved);
    }

    function onWheelCapture(e) {
        if (!isAssignModalOpen()) return;
        if (isModalControlTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        if (!state.captureHover) {
            shakeCaptureZone();
            return;
        }
        const up = e.deltaY < 0;
        const code = up ? MOUSE_WHEEL_UP : MOUSE_WHEEL_DOWN;
        acceptInput({ code: code, label: keyLabel(code) });
    }

    function applyCapturedKey() {
        if (!state.pendingAssign || state.capturedCode === null) return;
        const pending = state.pendingAssign;
        const accion = pending.accion;
        const indice = pending.indice;
        const bindings = ensureModeBindings();
        if (!bindings[accion]) {
            bindings[accion] = [null, null, null, null];
        }
        while (bindings[accion].length < MAX_ASSIGNS) {
            bindings[accion].push(null);
        }
        while (bindings[accion].length <= indice) {
            bindings[accion].push(null);
        }
        bindings[accion][indice] = state.capturedCode;

        const $accion = $("#acciones-list .dco-accion[data-accion='" + accion + "']");
        // Re-render para mantener X, índices y botón + alineados con la config
        renderAsignaciones($accion, bindings[accion]);
        closeKeyModal();
    }

    function removeAssignment($row) {
        const $accion = $row.closest(".dco-accion");
        const accion = $accion.attr("data-accion");
        const indice = Number($row.attr("data-indice"));
        const bindings = ensureModeBindings();
        if (bindings[accion] && indice >= 0) {
            bindings[accion][indice] = null;
        }
        $row.remove();
        updateAddButton($accion);
    }

    // ---------- Formulario inicial / defaults ----------

    function stayOnLoadForm(msg) {
        setLoadBusy(false);
        closeOptionsPanel();
        $("#app").addClass("hidden");
        $("#btn-save").addClass("hidden");
        $("#bottom-bar").addClass("hidden");
        $("#load-form").removeClass("hidden");
        if (msg) {
            $("#load-status").text(msg);
            toast(msg, "error");
        }
    }

    function showApp() {
        try {
            populateAllAcciones();
        } catch (err) {
            console.error(err);
            stayOnLoadForm(uiText("error.buildList"));
            return false;
        }
        setLoadBusy(false);
        $("#load-form").addClass("hidden");
        $("#app").removeClass("hidden");
        $("#bottom-bar").removeClass("hidden");
        $("#btn-save").removeClass("hidden");
        if (!state.legacyKeyboard) {
            $("#mode-select").removeClass("hidden").val(state.mode);
        } else {
            $("#mode-select").addClass("hidden");
        }
        return true;
    }

    function isOptionsObject(opts) {
        return !!(opts && typeof opts === "object" && !Array.isArray(opts));
    }

    function hasKeyboardSection(opts) {
        return !!(opts.keyboard_normal || opts.keyboard_custom || opts.keyboard);
    }

    function applyLoadedOptions(opts, sourceLabel, metaDate) {
        if (!isOptionsObject(opts)) {
            stayOnLoadForm(uiText("error.invalidConfig"));
            return false;
        }
        if (!hasKeyboardSection(opts)) {
            stayOnLoadForm(uiText("error.noKeyboardSection"));
            return false;
        }

        try {
            state.options = opts;
            state.tempModes = {};
            state.legacyKeyboard = false;

            if (opts.keyboard_normal || opts.keyboard_custom) {
                if (opts.keyboard_normal) {
                    state.mode = "keyboard_normal";
                } else {
                    state.mode = "keyboard_custom";
                }
                if (opts.keyboard_normal) {
                    state.tempModes.keyboard_normal = JSON.parse(JSON.stringify(opts.keyboard_normal));
                }
                if (opts.keyboard_custom) {
                    state.tempModes.keyboard_custom = JSON.parse(JSON.stringify(opts.keyboard_custom));
                }
                $("#mode-select").removeClass("hidden");
                $("#mode-field").show();
            } else if (opts.keyboard) {
                state.legacyKeyboard = true;
                state.mode = "keyboard";
                state.tempModes.keyboard = JSON.parse(JSON.stringify(opts.keyboard));
                $("#mode-select").addClass("hidden");
                $("#mode-field").hide();
            } else {
                stayOnLoadForm(uiText("error.noKeyboardData"));
                return false;
            }

            let verMsg = "";
            const dateRef = metaDate || opts.date || null;
            if (dateRef) {
                const build = resolveBuildFromDate(dateRef);
                if (build) {
                    verMsg = " [" + (build.ver || build.BuildID) + "]";
                }
            }

            if (!showApp()) {
                state.options = null;
                return false;
            }
            toast(uiText("toast.configLoaded") + (sourceLabel ? ": " + sourceLabel : "") + verMsg);
            $("#load-status").text("");
            return true;
        } catch (err) {
            console.error(err);
            state.options = null;
            stayOnLoadForm(uiText("error.applyConfig"));
            return false;
        }
    }

    function loadDefaultByOpt(optName) {
        const path = "json/default/options/" + optName;
        setLoadBusy(true);
        $.getJSON(path)
            .done(function (data) {
                const meta = state.defaultsList.find(function (x) { return x.opt === optName; });
                const ok = applyLoadedOptions(data, optName, meta && meta.date);
                if (!ok) setLoadBusy(false);
            })
            .fail(function (xhr, status, err) {
                setLoadBusy(false);
                stayOnLoadForm(uiText("error.defaultLoad", { name: optName }) + (err ? " (" + err + ")" : ""));
            });
    }

    function renderDefaultPicker() {
        const $list = $("#default-list").empty();
        if (!state.defaultsList.length) {
            $list.append($("<p>").text(uiText("error.defaultsEmpty")));
            return;
        }
        const items = state.defaultsList.slice().sort(function (a, b) {
            return String(b.date || "").localeCompare(String(a.date || ""));
        });
        items.forEach(function (item) {
            const ago = monthsDaysAgo(item.date);
            const build = resolveBuildFromDate(item.date);
            const ver = build ? (build.ver || build.BuildID) : (item.ver || "?");
            const $btn = $("<button type='button'>")
                .addClass("btn-dc btn-default-opt")
                .attr("data-opt", item.opt)
                .attr("data-date", item.date || "")
                .html(
                    "<span class='ver'>" + ver + "</span>" +
                    "<span class='opt-name'>" + item.opt + "</span>" +
                    (ago ? "<span class='ago'>" + ago + "</span>" : "")
                );
            $list.append($btn);
        });
        $("#default-picker").removeClass("hidden");
    }

    // ---------- Switch de modo ----------

    function switchMode(newMode) {
        if (!state.options || state.legacyKeyboard || newMode === state.mode) return;
        state.tempModes[state.mode] = JSON.parse(JSON.stringify(state.options[state.mode] || {}));
        if (state.tempModes[newMode]) {
            state.options[newMode] = JSON.parse(JSON.stringify(state.tempModes[newMode]));
        } else if (!state.options[newMode]) {
            state.options[newMode] = {};
        }
        state.mode = newMode;
        populateAllAcciones();
        toast(uiText("toast.profile", { mode: newMode }));
    }

    // ---------- Guardar (descarga) ----------

    function downloadOptions() {
        if (!state.options) return;
        state.tempModes[state.mode] = JSON.parse(JSON.stringify(ensureModeBindings() || {}));
        if (state.legacyKeyboard) {
            state.options.keyboard = state.tempModes.keyboard || state.options.keyboard;
        } else {
            if (state.tempModes.keyboard_normal) {
                state.options.keyboard_normal = state.tempModes.keyboard_normal;
            }
            if (state.tempModes.keyboard_custom) {
                state.options.keyboard_custom = state.tempModes.keyboard_custom;
            }
        }
        const blob = new Blob([JSON.stringify(state.options, null, "\t")], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "dc_options.json";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast(uiText("toast.downloadStarted"));
    }


    // ---------- Partículas de forja (brasas) ----------
    function initForgeParticles() {
        const canvas = document.getElementById("bg-particles");
        if (!canvas || !canvas.getContext) return;
        const ctx = canvas.getContext("2d");
        let w = 0;
        let h = 0;
        let particles = [];
        let raf = 0;
        const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) {
            canvas.style.display = "none";
            return;
        }

        function resize() {
            w = canvas.width = window.innerWidth;
            h = canvas.height = window.innerHeight;
            const count = Math.min(70, Math.max(28, Math.floor((w * h) / 28000)));
            if (particles.length > count) {
                particles.length = count;
            }
            while (particles.length < count) {
                particles.push(spawn(true));
            }
        }

        function spawn(randomY) {
            return {
                x: Math.random() * w,
                y: randomY ? Math.random() * h : h + 10 + Math.random() * 40,
                r: 0.6 + Math.random() * 2.2,
                vy: -(0.25 + Math.random() * 0.85),
                vx: (Math.random() - 0.5) * 0.35,
                life: 0,
                maxLife: 180 + Math.random() * 220,
                hue: 20 + Math.random() * 28, // naranja → ámbar
                alpha: 0.25 + Math.random() * 0.55
            };
        }

        function tick() {
            ctx.clearRect(0, 0, w, h);
            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                p.x += p.vx + Math.sin((p.life + p.x) * 0.02) * 0.15;
                p.y += p.vy;
                p.life += 1;
                // parpadeo suave
                const flicker = 0.75 + 0.25 * Math.sin(p.life * 0.15 + p.x);
                let a = p.alpha * flicker;
                if (p.life < 20) a *= p.life / 20;
                if (p.life > p.maxLife - 40) a *= (p.maxLife - p.life) / 40;

                if (p.y < -20 || p.life >= p.maxLife || p.x < -20 || p.x > w + 20) {
                    particles[i] = spawn(false);
                    continue;
                }

                const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3);
                g.addColorStop(0, "hsla(" + p.hue + ", 100%, 70%, " + a + ")");
                g.addColorStop(0.4, "hsla(" + (p.hue - 8) + ", 100%, 50%, " + (a * 0.45) + ")");
                g.addColorStop(1, "hsla(" + p.hue + ", 100%, 40%, 0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2);
                ctx.fill();
            }
            raf = requestAnimationFrame(tick);
        }

        resize();
        window.addEventListener("resize", resize);
        raf = requestAnimationFrame(tick);
    }

    // ---------- Eventos ----------

    function bindEvents() {
        // Expandir
        $("#acciones-list").on("click", ".accion-titulo", onExpandClick);

        // Video ended
        $("#acciones-list").on("ended", ".visor-video", onVideoEnded);

        // Carrusel (solo con expandido)
        $("#acciones-list").on("click", ".btn-carr-prev", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const $accion = $(this).closest(".dco-accion");
            if (!$accion.hasClass("expandido")) return;
            const idx = Number($accion.attr("data-variant-idx")) || 0;
            setVariantIndex($accion, idx - 1);
        });
        $("#acciones-list").on("click", ".btn-carr-next", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const $accion = $(this).closest(".dco-accion");
            if (!$accion.hasClass("expandido")) return;
            const idx = Number($accion.attr("data-variant-idx")) || 0;
            setVariantIndex($accion, idx + 1);
        });

        // Revelar spoiler
        $("#acciones-list").on("click", ".btn-reveal-spoiler", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const $accion = $(this).closest(".dco-accion");
            const idx = Number($accion.attr("data-variant-idx")) || 0;
            $accion.data("spoiler-revealed-" + idx, true);
            $accion.addClass("spoiler-revealed");
            $accion.find(".spoiler-overlay").attr("hidden", true);
            const video = ensureVideoSrc($accion);
            if ($accion.hasClass("expandido") && video) {
                video.play().catch(function () {});
            }
        });

        // Click en tecla -> modal (ignorar click en la X)
        $("#acciones-list").on("click", ".asignacion-texto", function (e) {
            if ($(e.target).closest(".btn-remove-assign").length) return;
            e.stopPropagation();
            const $row = $(this).closest("div[data-key]");
            openKeyModal({
                $row: $row,
                accion: $row.closest(".dco-accion").attr("data-accion"),
                indice: Number($row.attr("data-indice")),
                isNew: false
            });
        });

        // Quitar asignación
        $("#acciones-list").on("click", ".btn-remove-assign", function (e) {
            e.preventDefault();
            e.stopPropagation();
            removeAssignment($(this).closest("div[data-key]"));
        });

        // Agregar asignación (+)
        $("#acciones-list").on("click", ".btn-add-assign", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const $accion = $(this).closest(".dco-accion");
            if (countAssigns($accion) >= MAX_ASSIGNS) return;
            const accion = $accion.attr("data-accion");
            const bindings = ensureModeBindings();
            const indice = nextFreeIndice(bindings[accion]);
            if (indice < 0) return;
            openKeyModal({
                $row: null,
                accion: accion,
                indice: indice,
                isNew: true
            });
        });

        // Modal
        $("#btn-key-cancel").on("click", closeKeyModal);
        $("#btn-key-accept").on("click", applyCapturedKey);
        $("#key-modal .modal-backdrop").on("click", closeKeyModal);

        // Al activar asignaciones rápidas, el foco pasa a la zona de captura
        // para que las teclas no queden atrapadas en el checkbox.
        $("#chk-quick-assign").on("change", function () {
            if (!this.checked || !isAssignModalOpen()) return;
            focusCaptureZone();
            setCaptureArmed(true);
        });

        // Zona de captura: solo acepta input con hover
        $("#captured-key")
            .on("mouseenter", function () {
                const active = document.activeElement;
                const activeInQuick = !!(active && active !== this && active.closest && active.closest(".quick-assign"));
                if ((activeInQuick || $("#chk-quick-assign").is(":checked")) && active !== this) {
                    focusCaptureZone();
                }
                setCaptureArmed(true);
            })
            .on("mouseleave", function () {
                if (document.activeElement === this && $("#chk-quick-assign").is(":checked")) {
                    return;
                }
                setCaptureArmed(false);
            })
            .on("focus", function () {
                if ($("#chk-quick-assign").is(":checked")) {
                    setCaptureArmed(true);
                }
            })
            .on("blur", function () {
                if (!$(this).is(":hover")) {
                    setCaptureArmed(false);
                }
            })
            // keyup directo en la zona (además del listener de window)
            .on("keyup", function (e) {
                e.preventDefault();
                e.stopPropagation();
                if (!state.captureHover) {
                    shakeCaptureZone();
                    return;
                }
                const resolved = resolveKeyboardInput(e.originalEvent || e);
                if (resolved) acceptInput(resolved);
            })
            .on("mouseup", function (e) {
                setCaptureArmed(true);
                e.preventDefault();
                e.stopPropagation();
                if (e.button === 2) {
                    state.blockContextMenu = true;
                    setTimeout(function () { state.blockContextMenu = false; }, 500);
                }
                acceptInput(resolveMouseInput(e));
            })
            .on("mousedown", function (e) {
                // Central y derecho: sin autoscroll ni menú contextual.
                if (e.button === 1 || e.button === 2) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                if (e.button === 2) {
                    state.blockContextMenu = true;
                    setTimeout(function () { state.blockContextMenu = false; }, 500);
                }
            })
            .on("wheel", function (e) {
                setCaptureArmed(true);
                e.preventDefault();
                e.stopPropagation();
                const up = e.originalEvent.deltaY < 0;
                const code = up ? MOUSE_WHEEL_UP : MOUSE_WHEEL_DOWN;
                acceptInput({ code: code, label: keyLabel(code) });
            })
            .on("contextmenu", function (e) {
                e.preventDefault();
                e.stopPropagation();
                return false;
            });

        // Región
        $("#region-select").on("change", function () {
            loadKeyCodesForRegion($(this).val());
        });

        // Idioma
        $("#lang-select").on("change", function () {
            const lang = $(this).val();
            $.when(loadUi(lang), loadAccionesInfo(lang)).always(function () {
                hideTooltip();
                if ($("#default-picker").is(":visible")) renderDefaultPicker();
                if (state.options) {
                    try { populateAllAcciones(); } catch (err) { console.error(err); }
                }
            });
        });

        // Calidad video
        $("#quality-select").on("change", function () {
            state.quality = $(this).val() === "hq" ? "hq" : "lq";
            if (state.options) {
                try { populateAllAcciones(); } catch (err) { console.error(err); }
            }
        });

        // Agrupar por categoría
        $("#chk-group-cats").on("change", function () {
            state.groupByCat = $(this).is(":checked");
            if (state.options) {
                try { populateAllAcciones(); } catch (err) { console.error(err); }
            }
        });

        $("#split-select").on("change", function () {
            const max = getMaxSplitAllowed();
            let n = parseInt($(this).val(), 10) || 1;
            if (n < 1) n = 1;
            if (n > max) n = max;
            state.splitCount = n;
            applySplitLayout();
            onWindowResizeCollapse();
        });

        $("#chk-compact").on("change", function () {
            setCompactMode($(this).is(":checked"));
            if (state.options) {
                try { populateAllAcciones(); } catch (err) { console.error(err); }
            }
            onWindowResizeCollapse();
        });

        $(window).on("resize", function () {
            if (state.resizeCollapseTimer) clearTimeout(state.resizeCollapseTimer);
            state.resizeCollapseTimer = setTimeout(function () {
                state.resizeCollapseTimer = null;
                applySplitLayout();
                onWindowResizeCollapse();
            }, 600);
        });

        // Collapse de grupo
        $("#acciones-list").on("click", ".cat-group-header", function (e) {
            e.preventDefault();
            const $h = $(this);
            const $body = $h.next(".cat-group-body");
            const collapsed = $h.attr("data-collapsed") === "true";
            if (collapsed) {
                $h.attr("data-collapsed", "false");
                $h.find(".cat-chevron").text("▾");
                $body.removeClass("collapsed");
                // Al expandir la categoría se determinan sus .mp4
                loadGroupVideos($h.closest(".cat-group"));
            } else {
                $h.attr("data-collapsed", "true");
                $h.find(".cat-chevron").text("▸");
                $body.addClass("collapsed");
                $body.find(".visor-video").each(function () {
                    try { this.pause(); } catch (err) {}
                });
            }
            // display:contents en split hace que haya que forzar ocultar hijos
            if ($("#acciones-list").hasClass("layout-split")) {
                applyCategoryCollapseVisibility();
                applySplitLayout();
            }
        });

        // Modo
        $("#mode-select").on("change", function () {
            switchMode($(this).val());
        });

        // Form carga
        $("#file-options").on("change", function (e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            setLoadBusy(true);
            const reader = new FileReader();
            reader.onload = function (ev) {
                try {
                    const data = JSON.parse(ev.target.result);
                    const ok = applyLoadedOptions(data, file.name, data && data.version);
                    if (!ok) setLoadBusy(false);
                } catch (err) {
                    console.error(err);
                    setLoadBusy(false);
                    stayOnLoadForm(uiText("error.invalidJson"));
                }
                e.target.value = "";
            };
            reader.onerror = function () {
                setLoadBusy(false);
                stayOnLoadForm(uiText("error.readFile"));
            };
            reader.readAsText(file);
        });

        $("#btn-back").on("click", function () {
            goBackToLoad();
        });

        $("#btn-omitir").on("click", function () {
            renderDefaultPicker();
            // Si hay un solo default, se puede cargar directo; se deja elegir por claridad
        });

        $("#default-list").on("click", ".btn-default-opt", function () {
            loadDefaultByOpt($(this).attr("data-opt"));
        });

        $("#btn-save").on("click", downloadOptions);

        // Panel de opciones (barra inferior)
        $("#btn-options").on("click", function (e) {
            e.preventDefault();
            e.stopPropagation();
            toggleOptionsPanel();
        });
        $("#btn-options-close").on("click", function (e) {
            e.preventDefault();
            e.stopPropagation();
            closeOptionsPanel();
        });
        $("#options-panel").on("click", function (e) {
            e.stopPropagation();
        });
        $(document).on("click", function () {
            closeOptionsPanel();
        });
        $(document).on("keydown", function (e) {
            if (e.key === "Escape" || e.keyCode === 27) {
                closeOptionsPanel();
            }
        });
    }

    // ---------- Init ----------

    function initData() {
        // Detección de región antes de mostrar el form
        let detected = detectRegion();
        if (!detected) {
            toast(uiText("toast.regionNotListed"), "warn");
            detected = "EN_US";
        }
        state.region = normalizeRegion(detected);
        if (state.region !== detected) {
            // p.ej. ES_MX → ES_ES
            toast(uiText("toast.regionUnavailable", { region: detected, normalized: state.region }), "warn");
        }
        $("#region-select").val(state.region);
        state.quality = "lq";
        $("#quality-select").val("lq");
        state.groupByCat = true;
        state.splitCount = 3;
        state.compactMode = false;
        $("#chk-group-cats").prop("checked", true);
        setCompactMode(false);
        applySplitLayout();

        const pBase = $.getJSON("json/key_codes.json").done(function (data) {
            state.keyCodesBase = data;
        });
        const pAcc = $.getJSON("json/acciones.json").done(function (data) {
            state.acciones = data;
        });
        const pInfo = loadAccionesInfo(state.lang);
        const pDef = $.getJSON("json/default/default_options.json").done(function (data) {
            state.defaultsList = data || [];
        });
        const pDepot = $.getJSON("json/dc_builds/depot_history.json").done(function (data) {
            state.depotHistory = data || [];
        }).fail(function () {
            state.depotHistory = [];
        });

        $.when(pBase, pAcc, pInfo, pDef, pDepot).always(function () {
            loadKeyCodesForRegion(state.region);
            if (!state.acciones || !Object.keys(state.acciones).length) {
                toast(uiText("toast.accionesLoadFailed"), "error");
            }
            // #default-picker se muestra solo al pulsar Omitir
        });
    }

    $(function () {
        initForgeParticles();
        bindEvents();
        bindTooltipEvents();

        // Precarga de assets UI → blob URLs
        preloadImages().then(function () {
            // ok
        });

        // Idioma de la UI y del contenido
        state.lang = detectLanguage();
        $("#lang-select").val(state.lang);

        // Cargar los textos de la UI antes de inicializar el resto
        loadUi(state.lang).always(initData);
    });

})(jQuery);
