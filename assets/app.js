/* WooCraft Ops — Bilingual EN/TR switcher + interactive synthetic inspection gate */
(function () {
  "use strict";

  const STORAGE_KEY = "woocraft_ops_lang";

  const REFUND_SAMPLE = [
    {
      id: "SHIRT-L",
      sku: "SHIRT-L",
      en: "Linen Shirt (L)",
      tr: "Keten Gömlek (L)",
      cohort: "mature",
      sold: 200,
      refunded: 100,
      unmapped: false,
      noteEn: "Matched to Oct 2026 sale cohort (>30d mature). Pending orders excluded.",
      noteTr: "Ekim 2026 satış kohortuyla eşleşti (>30g olgun). Bekleyen siparişler hariç.",
    },
    {
      id: "SHIRT-M",
      sku: "SHIRT-M",
      en: "Linen Shirt (M)",
      tr: "Keten Gömlek (M)",
      cohort: "pending",
      sold: 100,
      refunded: 0,
      unmapped: false,
      noteEn: "Order date <30 days old. Held outside mature refund denominator.",
      noteTr: "Sipariş tarihi <30 gün. Olgun iade paydasının dışında tutuluyor.",
    },
    {
      id: "MUG-ORD",
      sku: "MUG",
      en: "Ceramic Mug (Order-level)",
      tr: "Seramik Kupa (Sipariş bazlı)",
      cohort: "mature",
      sold: 50,
      refunded: 40,
      unmapped: true,
      noteEn: "Unmapped refund (>20% threshold). Flagged for manual completeness review.",
      noteTr: "Eşlenmemiş iade (>%20 eşiği). Manuel tamlık kontrolü için işaretlendi.",
    },
  ];

  const DECLINE_SAMPLE = [
    {
      id: "#101–103",
      order: "#101–103",
      ip: "1.2.3.4",
      email: "bot+1..3@gmail.com",
      reasonEn: "card_declined (3x in 40s)",
      reasonTr: "card_declined (40 sn içinde 3x)",
      status: "hold",
      noteEn: "Canonical Gmail alias + burst window (<10m). Isolated — zero email sent.",
      noteTr: "Gmail alias kümesi + ani patlama (<10 dk). İzole edildi — e-posta gönderilmez.",
    },
    {
      id: "#104–106",
      order: "#104–106",
      ip: "5.6.7.8–10",
      email: "x1..3@test.net",
      reasonEn: "do_not_honor (burst wave)",
      reasonTr: "do_not_honor (saldırı dalgası)",
      status: "hold",
      noteEn: "Cross-IP 10-min burst wave detected. Held to protect sender reputation.",
      noteTr: "Çapraz IP 10 dk saldırı dalgası tespit edildi. Gönderici itibarı için durduruldu.",
    },
    {
      id: "#107",
      order: "#107",
      ip: "9.9.9.9",
      email: "real@buyer.org",
      reasonEn: "authentication_required (3DS)",
      reasonTr: "authentication_required (3DS)",
      status: "safe",
      noteEn: "Outside burst window, recoverable 3DS timeout. Safe for signed retry email.",
      noteTr: "Patlama penceresi dışında, kurtarılabilir 3DS zaman aşımı. İmzalı linke uygun.",
    },
    {
      id: "#201",
      order: "#201",
      ip: "8.8.8.8",
      email: "a@corp.com",
      reasonEn: "expired_card (3 days apart)",
      reasonTr: "expired_card (3 gün arayla)",
      status: "safe",
      noteEn: "Spread-out office/NAT IP across 3 days. Not falsely flagged as bot wave.",
      noteTr: "3 güne yayılmış ofis/NAT IP. Bot dalgası olarak yanlış işaretlenmez.",
    },
  ];

  const UI_STRINGS = {
    en: {
      colItem: "SKU / Product",
      colCohort: "Cohort",
      colRatio: "Refund / Sales",
      colRate: "Rate",
      colOrder: "Order",
      colReason: "Gateway Note",
      colGate: "Gate",
      mature: "Mature (30d+)",
      pending: "Pending (<30d)",
      unmapped: "Unmapped",
      hold: "Hold (Bot)",
      safe: "Real Buyer",
      allRows: "All",
      matureOnly: "Mature only",
      holdOnly: "Held only",
      safeOnly: "Safe only",
      resetIso: "Clear focus",
      rrSummary: "Mature cohort: $100 / $200 = 50.0% · Unmapped warning triggered: $40 / $140 = 28.6% (>20% threshold)",
      dgSummary: "Wave detected: 6 suspected bot orders isolated · 2 real buyers cleared for one-click retry email.",
    },
    tr: {
      colItem: "SKU / Ürün",
      colCohort: "Kohort",
      colRatio: "İade / Satış",
      colRate: "Oran",
      colOrder: "Sipariş",
      colReason: "Gateway Notu",
      colGate: "Kapı",
      mature: "Olgun (30g+)",
      pending: "Bekleyen (<30g)",
      unmapped: "Eşlenmemiş",
      hold: "Beklet (Bot)",
      safe: "Gerçek Alıcı",
      allRows: "Tümü",
      matureOnly: "Yalnız olgun",
      holdOnly: "Yalnız bot",
      safeOnly: "Yalnız güvenli",
      resetIso: "Odak temizle",
      rrSummary: "Olgun kohort: $100 / $200 = %50,0 · Eşlenmemiş uyarısı aktif: $40 / $140 = %28,6 (>%20 eşiği)",
      dgSummary: "Dalga algılandı: 6 şüpheli bot siparişi izole edildi · 2 gerçek alıcı tek tık e-postaya uygun.",
    },
  };

  let currentLang = "en";
  let activeGate = "refund";
  let activeFilter = "all";
  let selectedRowId = null;

  function applyLang(lang) {
    currentLang = lang === "tr" ? "tr" : "en";
    document.documentElement.lang = currentLang;
    try {
      localStorage.setItem(STORAGE_KEY, currentLang);
    } catch (_) {
      /* ignore storage blocks */
    }
    document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.langBtn === currentLang ? "true" : "false");
    });
    document.querySelectorAll("[data-i18n-en]").forEach((el) => {
      const val = el.getAttribute(currentLang === "tr" ? "data-i18n-tr" : "data-i18n-en");
      if (val !== null) {
        if (el.hasAttribute("data-i18n-html")) {
          el.innerHTML = val;
        } else {
          el.textContent = val;
        }
      }
    });
    renderGate();
  }

  function renderGate() {
    const mount = document.getElementById("gate-mount");
    if (!mount) return;
    const t = UI_STRINGS[currentLang];
    const summaryEl = document.getElementById("gate-summary");
    const filterEl = document.getElementById("gate-filters");
    const detailEl = document.getElementById("gate-detail");

    document.querySelectorAll("[data-gate-tab]").forEach((tab) => {
      tab.setAttribute("aria-selected", tab.dataset.gateTab === activeGate ? "true" : "false");
    });

    if (filterEl) {
      const pills =
        activeGate === "refund"
          ? [
              ["all", t.allRows],
              ["mature", t.matureOnly],
            ]
          : [
              ["all", t.allRows],
              ["hold", t.holdOnly],
              ["safe", t.safeOnly],
            ];
      filterEl.innerHTML = pills
        .map(
          ([k, label]) =>
            `<button type="button" class="filter-pill" data-filter="${k}" aria-pressed="${activeFilter === k}">${label}</button>`
        )
        .join("");
      if (selectedRowId) {
        filterEl.innerHTML += `<button type="button" class="filter-pill" data-clear-iso="1">${t.resetIso}</button>`;
      }
      filterEl.querySelectorAll("[data-filter]").forEach((b) => {
        b.addEventListener("click", () => {
          activeFilter = b.dataset.filter;
          selectedRowId = null;
          renderGate();
        });
      });
      const clr = filterEl.querySelector("[data-clear-iso]");
      if (clr) {
        clr.addEventListener("click", () => {
          selectedRowId = null;
          renderGate();
        });
      }
    }

    if (activeGate === "refund") {
      const rows = REFUND_SAMPLE.filter((r) => activeFilter === "all" || r.cohort === "mature");
      mount.innerHTML = `
        <table class="manifest-table">
          <thead>
            <tr>
              <th>${t.colItem}</th>
              <th>${t.colCohort}</th>
              <th>${t.colRatio}</th>
              <th>${t.colRate}</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                const dim = selectedRowId && selectedRowId !== r.id ? "is-dimmed" : "";
                const sel = selectedRowId === r.id ? "is-selected" : "";
                const badgeCls = r.unmapped ? "badge-hold" : r.cohort === "pending" ? "badge-warn" : "badge-safe";
                const badgeLbl = r.unmapped ? t.unmapped : r.cohort === "pending" ? t.pending : t.mature;
                const rate = r.cohort === "pending" ? "—" : `${((r.refunded / r.sold) * 100).toFixed(1)}%`;
                return `<tr tabindex="0" data-row-id="${r.id}" class="${dim} ${sel}">
                  <td><strong>${currentLang === "tr" ? r.tr : r.en}</strong><br><span class="mono" style="font-size:0.75rem;color:#3c5060;">${r.sku}</span></td>
                  <td><span class="badge ${badgeCls}">${badgeLbl}</span></td>
                  <td class="num">$${r.refunded} / $${r.sold}</td>
                  <td class="num"><strong>${rate}</strong></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>`;
      if (summaryEl) {
        summaryEl.className = "gate-summary is-warn";
        summaryEl.textContent = t.rrSummary;
      }
      if (detailEl) {
        const hit = REFUND_SAMPLE.find((r) => r.id === selectedRowId);
        detailEl.textContent = hit
          ? currentLang === "tr"
            ? `${hit.tr}: ${hit.noteTr}`
            : `${hit.en}: ${hit.noteEn}`
          : currentLang === "tr"
            ? "Herhangi bir satıra tıklayarak o kohortun kuralını izole edin."
            : "Click any row to isolate that cohort's calculation rule.";
      }
    } else {
      const rows = DECLINE_SAMPLE.filter((r) => activeFilter === "all" || r.status === activeFilter);
      mount.innerHTML = `
        <table class="manifest-table">
          <thead>
            <tr>
              <th>${t.colOrder}</th>
              <th>${t.colReason}</th>
              <th>${t.colGate}</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                const dim = selectedRowId && selectedRowId !== r.id ? "is-dimmed" : "";
                const sel = selectedRowId === r.id ? "is-selected" : "";
                const badgeCls = r.status === "hold" ? "badge-hold" : "badge-safe";
                const badgeLbl = r.status === "hold" ? t.hold : t.safe;
                return `<tr tabindex="0" data-row-id="${r.id}" class="${dim} ${sel}">
                  <td><strong class="num">${r.order}</strong><br><span class="mono" style="font-size:0.74rem;color:#3c5060;">${r.ip}</span></td>
                  <td>${currentLang === "tr" ? r.reasonTr : r.reasonEn}<br><span class="mono" style="font-size:0.74rem;color:#3c5060;">${r.email}</span></td>
                  <td><span class="badge ${badgeCls}">${badgeLbl}</span></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>`;
      if (summaryEl) {
        summaryEl.className = "gate-summary is-alert";
        summaryEl.textContent = t.dgSummary;
      }
      if (detailEl) {
        const hit = DECLINE_SAMPLE.find((r) => r.id === selectedRowId);
        detailEl.textContent = hit
          ? currentLang === "tr"
            ? `${hit.order}: ${hit.noteTr}`
            : `${hit.order}: ${hit.noteEn}`
          : currentLang === "tr"
            ? "Herhangi bir sipariş satırına tıklayarak bot-dalga kararını izole edin."
            : "Click any order row to isolate the bot-wave decision.";
      }
    }

    mount.querySelectorAll("tbody tr[data-row-id]").forEach((tr) => {
      const toggle = () => {
        selectedRowId = selectedRowId === tr.dataset.rowId ? null : tr.dataset.rowId;
        renderGate();
      };
      tr.addEventListener("click", toggle);
      tr.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
      btn.addEventListener("click", () => applyLang(btn.dataset.langBtn));
    });
    document.querySelectorAll("[data-gate-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        activeGate = tab.dataset.gateTab;
        activeFilter = "all";
        selectedRowId = null;
        renderGate();
      });
    });
    let saved = "en";
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === "tr" || v === "en") saved = v;
      else if ((navigator.language || "").toLowerCase().startsWith("tr")) saved = "tr";
    } catch (_) {
      /* ignore */
    }
    const urlLang = new URLSearchParams(window.location.search).get("lang");
    if (urlLang === "tr" || urlLang === "en") saved = urlLang;
    applyLang(saved);
  });
})();
