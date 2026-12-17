(function () {
  "use strict";

  var cfg = window.FIREBASE_CONFIG || {};
  var configured =
    cfg.apiKey && !String(cfg.apiKey).startsWith("YOUR_") &&
    cfg.projectId && !String(cfg.projectId).startsWith("YOUR_");

  function $(id) { return document.getElementById(id); }

  if (!configured) {
    $("setupView").classList.remove("hidden");
    return;
  }

  firebase.initializeApp(cfg);
  var auth = firebase.auth();
  var db = firebase.firestore();
  var col = db.collection("licenses");

  var licences = [];
  var editingId = null;
  var unsubscribe = null;

  // ------------------------------------------------------------ helpers
  function pad(n) { return String(n).padStart(2, "0"); }

  function dateToIso(value) {
    // End of the chosen day in the admin's local time, saved as UTC.
    var p = value.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2], 23, 59, 59).toISOString();
  }

  function isoToDateInput(iso) {
    var d = new Date(iso);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return pad(d.getDate()) + "-" + pad(d.getMonth() + 1) + "-" + d.getFullYear();
  }

  function newKey() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    var s = "";
    for (var i = 0; i < 16; i++) {
      if (i > 0 && i % 4 === 0) s += "-";
      s += chars[bytes[i] % chars.length];
    }
    return "MP-" + s;
  }

  function statusOf(l) {
    if (l.active === false) return { cls: "revoked", text: "Revoked" };
    var exp = new Date(l.expiresAt).getTime();
    var now = Date.now();
    if (!exp || exp <= now) return { cls: "expired", text: "Expired" };
    var days = Math.ceil((exp - now) / 86400000);
    if (days <= 7) return { cls: "soon", text: "Active – " + days + " day" + (days === 1 ? "" : "s") + " left" };
    return { cls: "active", text: "Active – " + days + " days left" };
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
    return Promise.resolve();
  }

  // ------------------------------------------------------------ auth
  $("loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    $("loginErr").textContent = "";
    var email = $("email").value.trim();
    var pass = $("password").value;
    auth.signInWithEmailAndPassword(email, pass).catch(function (err) {
      var code = err && err.code ? err.code : "";
      if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
        $("loginErr").textContent = "Wrong email or password.";
      } else if (code === "auth/too-many-requests") {
        $("loginErr").textContent = "Too many attempts. Wait a moment and try again.";
      } else if (code === "auth/operation-not-allowed") {
        $("loginErr").textContent = "Email/Password sign-in is not enabled in Firebase.";
      } else {
        $("loginErr").textContent = err && err.message ? err.message : "Sign in failed.";
      }
    });
  });

  $("logoutBtn").addEventListener("click", function () { auth.signOut(); });

  auth.onAuthStateChanged(function (user) {
    if (unsubscribe) { unsubscribe(); unsubscribe = null; }
    if (user) {
      $("loginView").classList.add("hidden");
      $("appView").classList.remove("hidden");
      $("userEmail").textContent = user.email || "";
      $("password").value = "";
      startList();
    } else {
      $("appView").classList.add("hidden");
      $("loginView").classList.remove("hidden");
      licences = [];
      editingId = null;
    }
  });

  function startList() {
    unsubscribe = col.onSnapshot(function (snap) {
      licences = snap.docs.map(function (d) {
        var data = d.data() || {};
        return {
          id: d.id,
          company: data.company || "",
          active: data.active !== false,
          expiresAt: data.expiresAt || "",
          notes: data.notes || "",
          createdAt: data.createdAt || ""
        };
      });
      render();
    }, function (err) {
      $("emptyMsg").textContent = "Cannot load licences: " + err.message;
      $("emptyMsg").classList.remove("hidden");
    });
  }

  // ------------------------------------------------------------ create
  $("genCode").addEventListener("click", function () {
    $("cCode").value = newKey();
    $("cCode").focus();
  });

  function cleanCode(value) {
    return String(value || "").trim().toUpperCase();
  }

  $("createForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var msg = $("createMsg");
    msg.className = "msg";
    msg.textContent = "";

    var company = $("cCompany").value.trim();
    var code = cleanCode($("cCode").value);
    $("cCode").value = code;
    var expiryVal = $("cExpiry").value;
    var notes = $("cNotes").value.trim();
    if (!company) { msg.classList.add("bad"); msg.textContent = "Enter the company name."; return; }
    if (!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code)) {
      msg.classList.add("bad"); msg.textContent = "Company code must be 3 to 32 letters, numbers or hyphens."; return;
    }
    if (!expiryVal) { msg.classList.add("bad"); msg.textContent = "Choose the expiry date."; return; }

    var now = new Date().toISOString();
    var btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    col.doc(code).get().then(function (snap) {
      if (snap.exists) {
        msg.className = "msg bad";
        msg.textContent = "Company code " + code + " already exists. Use another code.";
        return;
      }
      return col.doc(code).set({
        company: company,
        active: true,
        expiresAt: dateToIso(expiryVal),
        notes: notes,
        createdAt: now,
        updatedAt: now
      }).then(function () {
        $("cCompany").value = "";
        $("cCode").value = "";
        $("cNotes").value = "";
        $("cExpiry").value = "";
        msg.className = "msg ok";
        msg.textContent = "Licence created. Company code: " + code;
        copyText(code);
      });
    }).catch(function (err) {
      msg.className = "msg bad";
      msg.textContent = "Could not save: " + err.message;
    }).then(function () { btn.disabled = false; });
  });

  // ------------------------------------------------------------ render
  $("search").addEventListener("input", render);

  function render() {
    var rows = $("rows");
    rows.innerHTML = "";

    var q = $("search").value.trim().toLowerCase();
    var list = licences.filter(function (l) {
      return !q || l.company.toLowerCase().indexOf(q) >= 0 || l.id.toLowerCase().indexOf(q) >= 0;
    });
    list.sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });

    var now = Date.now();
    var active = 0, soon = 0, dead = 0;
    licences.forEach(function (l) {
      var st = statusOf(l);
      if (st.cls === "active") active++;
      else if (st.cls === "soon") { active++; soon++; }
      else dead++;
    });
    $("statTotal").textContent = licences.length;
    $("statActive").textContent = active;
    $("statSoon").textContent = soon;
    $("statDead").textContent = dead;

    $("emptyMsg").classList.toggle("hidden", list.length > 0);
    $("emptyMsg").textContent = licences.length === 0 ? "No licences yet. Create the first one on the left." : "No licence matches the search.";

    list.forEach(function (l) {
      var st = statusOf(l);
      var tr = document.createElement("tr");

      var tdCompany = document.createElement("td");
      tdCompany.textContent = l.company || "—";
      if (l.notes) {
        var note = document.createElement("span");
        note.className = "notes";
        note.textContent = l.notes;
        tdCompany.appendChild(note);
      }

      var tdKey = document.createElement("td");
      var code = document.createElement("span");
      code.className = "key";
      code.textContent = l.id;
      tdKey.appendChild(code);

      var tdExp = document.createElement("td");
      tdExp.textContent = formatDate(l.expiresAt);

      var tdStatus = document.createElement("td");
      var badge = document.createElement("span");
      badge.className = "badge " + st.cls;
      badge.textContent = st.text;
      tdStatus.appendChild(badge);

      var tdActions = document.createElement("td");
      var box = document.createElement("div");
      box.className = "actions";
      box.appendChild(makeBtn("Copy", "", function () {
        copyText(l.id);
      }));
      box.appendChild(makeBtn("+30 days", "", function () {
        var base = Math.max(now, new Date(l.expiresAt).getTime() || 0);
        var next = new Date(base + 30 * 86400000);
        next.setHours(23, 59, 59, 0);
        col.doc(l.id).update({ expiresAt: next.toISOString(), updatedAt: new Date().toISOString() })
          .catch(function (err) { alert("Update failed: " + err.message); });
      }));
      box.appendChild(makeBtn("Edit", "", function () { openEdit(l); }));
      box.appendChild(makeBtn(l.active ? "Revoke" : "Activate", "", function () {
        col.doc(l.id).update({ active: !l.active, updatedAt: new Date().toISOString() })
          .catch(function (err) { alert("Update failed: " + err.message); });
      }));
      box.appendChild(makeBtn("Delete", "danger", function () {
        if (!confirm("Delete the licence for " + l.company + "?\nThe software will stop working.")) return;
        col.doc(l.id).delete().catch(function (err) { alert("Delete failed: " + err.message); });
      }));
      tdActions.appendChild(box);

      tr.appendChild(tdCompany);
      tr.appendChild(tdKey);
      tr.appendChild(tdExp);
      tr.appendChild(tdStatus);
      tr.appendChild(tdActions);
      rows.appendChild(tr);
    });
  }

  function makeBtn(text, extra, onClick) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn ghost tiny" + (extra ? " " + extra : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  // ------------------------------------------------------------ edit modal
  function openEdit(l) {
    editingId = l.id;
    $("eKey").textContent = l.id;
    $("eCompany").value = l.company;
    $("eExpiry").value = l.expiresAt ? isoToDateInput(l.expiresAt) : "";
    $("eNotes").value = l.notes;
    $("eActive").checked = l.active;
    $("editErr").textContent = "";
    $("editModal").classList.remove("hidden");
  }

  function closeEdit() {
    editingId = null;
    $("editModal").classList.add("hidden");
  }

  $("editCancel").addEventListener("click", closeEdit);
  $("editModal").addEventListener("click", function (e) {
    if (e.target === $("editModal")) closeEdit();
  });

  $("editForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!editingId) return;
    var company = $("eCompany").value.trim();
    var expiryVal = $("eExpiry").value;
    if (!company || !expiryVal) { $("editErr").textContent = "Company and expiry date are required."; return; }
    col.doc(editingId).update({
      company: company,
      expiresAt: dateToIso(expiryVal),
      notes: $("eNotes").value.trim(),
      active: $("eActive").checked,
      updatedAt: new Date().toISOString()
    }).then(closeEdit).catch(function (err) {
      $("editErr").textContent = "Could not save: " + err.message;
    });
  });
})();
