
const ADMIN_PIN = "1234";
const WHATSAPP_NUMBER = "385998235901";

const SLOT_KEY = "jakov_slots";
const REQUEST_KEY = "jakov_requests";

let slots = JSON.parse(localStorage.getItem(SLOT_KEY) || "[]");
let requests = JSON.parse(localStorage.getItem(REQUEST_KEY) || "[]");

const $ = (id) => document.getElementById(id);

function saveData() {
    localStorage.setItem(SLOT_KEY, JSON.stringify(slots));
    localStorage.setItem(REQUEST_KEY, JSON.stringify(requests));
}

function formatDate(date) {
    return new Date(date + "T00:00:00").toLocaleDateString("hr-HR");
}

function renderBookingDates() {
    const dateSelect = $("date");
    const timeSelect = $("time");
    const selectedDate = dateSelect.value;

    dateSelect.innerHTML = '<option value="">Odaberi datum</option>';

    const freeSlots = slots
        .filter(slot => slot.status === "free")
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

    const dates = [...new Set(freeSlots.map(slot => slot.date))];

    dates.forEach(date => {
        const option = document.createElement("option");
        option.value = date;
        option.textContent = formatDate(date);
        dateSelect.appendChild(option);
    });

    if (dates.includes(selectedDate)) {
        dateSelect.value = selectedDate;
    }

    renderBookingTimes();
}

function renderBookingTimes() {
    const date = $("date").value;
    const timeSelect = $("time");

    timeSelect.innerHTML = '<option value="">Odaberi vrijeme</option>';

    slots
        .filter(slot => slot.date === date && slot.status === "free")
        .sort((a, b) => a.time.localeCompare(b.time))
        .forEach(slot => {
            const option = document.createElement("option");
            option.value = slot.time;
            option.textContent = slot.time;
            timeSelect.appendChild(option);
        });
}

$("date").addEventListener("change", renderBookingTimes);

$("booking-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const name = $("client-name").value.trim();
    const phone = $("client-phone").value.trim();
    const service = $("service").value;
    const date = $("date").value;
    const time = $("time").value;

    const slot = slots.find(item =>
        item.date === date &&
        item.time === time &&
        item.status === "free"
    );

    if (!slot) {
        $("booking-message").textContent =
            "Ovaj termin više nije dostupan. Odaberi drugi.";
        renderBookingDates();
        return;
    }

    const request = {
        id: Date.now(),
        name,
        phone,
        service,
        date,
        time,
        status: "pending"
    };

    requests.push(request);
    slot.status = "pending";
    slot.requestId = request.id;

    saveData();
    renderAll();

    $("booking-message").textContent =
        "Zahtjev je spremljen. Otvara se WhatsApp za slanje poruke.";

    const message =
        `Pozdrav Jakove! Želim rezervirati termin.%0A%0A` +
        `Ime: ${encodeURIComponent(name)}%0A` +
        `Broj: ${encodeURIComponent(phone)}%0A` +
        `Usluga: ${encodeURIComponent(service)}%0A` +
        `Datum: ${encodeURIComponent(formatDate(date))}%0A` +
        `Vrijeme: ${encodeURIComponent(time)}%0A%0A` +
        `Čekam tvoju potvrdu.`;

    window.open(
        `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`,
        "_blank"
    );

    $("booking-form").reset();
    renderBookingDates();
});

// ADMIN PANEL

$("admin-open").addEventListener("click", () => {
    $("admin-section").hidden = false;
    $("admin-section").scrollIntoView({ behavior: "smooth" });

    if (sessionStorage.getItem("jakov_admin") === "true") {
        openDashboard();
    }
});

$("login-form").addEventListener("submit", function(event) {
    event.preventDefault();

    if ($("admin-pin").value === ADMIN_PIN) {
        sessionStorage.setItem("jakov_admin", "true");
        $("login-error").textContent = "";
        $("admin-pin").value = "";
        openDashboard();
    } else {
        $("login-error").textContent = "Pogrešan PIN.";
    }
});

function openDashboard() {
    $("admin-login").hidden = true;
    $("admin-dashboard").hidden = false;
    renderAll();
}

$("logout-button").addEventListener("click", () => {
    sessionStorage.removeItem("jakov_admin");
    $("admin-dashboard").hidden = true;
    $("admin-login").hidden = false;
});

$("slot-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const date = $("slot-date").value;
    const time = $("slot-time").value;

    if (!date || !time) return;

    const exists = slots.some(slot =>
        slot.date === date && slot.time === time
    );

    if (exists) {
        alert("Ovaj termin već postoji.");
        return;
    }

    slots.push({
        id: Date.now(),
        date,
        time,
        status: "free"
    });

    saveData();
    $("slot-form").reset();
    renderAll();
});

function deleteSlot(id) {
    const slot = slots.find(item => item.id === id);

    if (!slot || slot.status !== "free") return;

    slots = slots.filter(item => item.id !== id);
    saveData();
    renderAll();
}

function confirmRequest(id) {
    const request = requests.find(item => item.id === id);
    const slot = slots.find(item => item.requestId === id);

    if (!request || !slot) return;

    request.status = "confirmed";
    slot.status = "booked";

    saveData();
    renderAll();
}

function rejectRequest(id) {
    const request = requests.find(item => item.id === id);
    const slot = slots.find(item => item.requestId === id);

    if (!request || !slot) return;

    request.status = "rejected";
    slot.status = "free";
    delete slot.requestId;

    saveData();
    renderAll();
}

function cancelBooking(id) {
    const request = requests.find(item => item.id === id);
    const slot = slots.find(item => item.requestId === id);

    if (!request || !slot) return;

    request.status = "cancelled";
    slot.status = "free";
    delete slot.requestId;

    saveData();
    renderAll();
}

function renderSlots() {
    const container = $("slots-list");
    container.innerHTML = "";

    const sorted = [...slots].sort((a, b) =>
        (a.date + a.time).localeCompare(b.date + b.time)
    );

    if (!sorted.length) {
        container.innerHTML = '<p class="empty-message">Još nema dodanih termina.</p>';
        return;
    }

    sorted.forEach(slot => {
        const item = document.createElement("div");
        item.className = "admin-item";

        const details = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = `${formatDate(slot.date)} · ${slot.time}`;

        const status = document.createElement("p");
        status.textContent =
            slot.status === "free" ? "Slobodan" :
            slot.status === "pending" ? "Na čekanju" : "Rezerviran";

        details.append(title, status);
        item.appendChild(details);

        if (slot.status === "free") {
            const button = document.createElement("button");
            button.textContent = "Obriši";
            button.addEventListener("click", () => deleteSlot(slot.id));
            item.appendChild(button);
        }

        container.appendChild(item);
    });
}

function renderRequests() {
    const container = $("requests-list");
    container.innerHTML = "";

    const pending = requests.filter(item => item.status === "pending");

    if (!pending.length) {
        container.innerHTML = '<p class="empty-message">Nema novih zahtjeva.</p>';
        return;
    }

    pending.forEach(request => {
        const item = document.createElement("div");
        item.className = "admin-item";

        const details = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = request.name;

        const info = document.createElement("p");
        info.textContent =
            `${request.service} · ${formatDate(request.date)} · ${request.time} · ${request.phone}`;

        details.append(title, info);

        const actions = document.createElement("div");
        actions.className = "admin-actions";

        const accept = document.createElement("button");
        accept.textContent = "Potvrdi";
        accept.addEventListener("click", () => confirmRequest(request.id));

        const reject = document.createElement("button");
        reject.textContent = "Odbij";
        reject.addEventListener("click", () => rejectRequest(request.id));

        actions.append(accept, reject);
        item.append(details, actions);
        container.appendChild(item);
    });
}

function renderConfirmed() {
    const container = $("confirmed-list");
    container.innerHTML = "";

    const confirmed = requests.filter(item => item.status === "confirmed");

    if (!confirmed.length) {
        container.innerHTML = '<p class="empty-message">Nema potvrđenih rezervacija.</p>';
        return;
    }

    confirmed.forEach(request => {
        const item = document.createElement("div");
        item.className = "admin-item";

        const details = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = request.name;

        const info = document.createElement("p");
        info.textContent =
            `${request.service} · ${formatDate(request.date)} · ${request.time} · ${request.phone}`;

        details.append(title, info);

        const cancel = document.createElement("button");
        cancel.textContent = "Otkaži";
        cancel.addEventListener("click", () => cancelBooking(request.id));

        item.append(details, cancel);
        container.appendChild(item);
    });
}

function renderStats() {
    $("free-count").textContent =
        slots.filter(item => item.status === "free").length;

    $("pending-count").textContent =
        requests.filter(item => item.status === "pending").length;

    $("booked-count").textContent =
        requests.filter(item => item.status === "confirmed").length;
}

function renderAll() {
    renderBookingDates();

    if (sessionStorage.getItem("jakov_admin") === "true") {
        renderStats();
        renderSlots();
        renderRequests();
        renderConfirmed();
    }
}

// Početno učitavanje

const today = new Date().toISOString().split("T")[0];
$("slot-date").min = today;

if (sessionStorage.getItem("jakov_admin") === "true") {
    openDashboard();
}

renderAll();

/* GLATKA NAVIGACIJA I AUTOMATSKO OZNAČAVANJE */

const navigationLinks = document.querySelectorAll(
    '.navbar .nav-link[href^="#"]'
);

function setActiveLink(id) {
    navigationLinks.forEach(link => {
        link.classList.toggle(
            "active",
            link.getAttribute("href") === `#${id}`
        );
    });

    $("admin-open").classList.toggle("active", id === "admin-section");
}

// Klik na stavke navigacije
navigationLinks.forEach(link => {
    link.addEventListener("click", function() {
        const targetId = this.getAttribute("href").substring(1);
        setActiveLink(targetId);
    });
});

// Klik na Admin
$("admin-open").addEventListener("click", function() {
    setActiveLink("admin-section");
});

// Prepoznavanje dijela stranice koji je trenutno vidljiv
const observedSections = [
    document.getElementById("pocetna"),
    document.getElementById("usluge"),
    document.getElementById("rezervacija"),
    document.getElementById("kontakt"),
    document.getElementById("admin-section")
].filter(Boolean);

const sectionObserver = new IntersectionObserver(entries => {
    const visibleSections = entries
        .filter(entry => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

    if (visibleSections.length > 0) {
        setActiveLink(visibleSections[0].target.id);
    }
}, {
    root: null,
    rootMargin: "-110px 0px -45% 0px",
    threshold: [0, 0.1, 0.25, 0.5]
});

observedSections.forEach(section => {
    sectionObserver.observe(section);
});

/* NAPREDNA ANALITIKA I ZARADA */

const HAIRCUT_PRICE = 5;

function markCompleted(id) {
    const request = requests.find(item => item.id === id);
    const slot = slots.find(item => item.requestId === id);

    if (!request || request.status !== "confirmed") return;

    request.status = "completed";

    if (slot) {
        slot.status = "completed";
    }

    saveData();
    renderAll();
}

function getCompletedRequests() {
    return requests.filter(item => item.status === "completed");
}

function getRevenue() {
    return getCompletedRequests().length * HAIRCUT_PRICE;
}

function getMonthlyRevenue() {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();

    return getCompletedRequests()
        .filter(item => {
            const date = new Date(item.date + "T12:00:00");
            return date.getMonth() === month &&
                   date.getFullYear() === year;
        }).length * HAIRCUT_PRICE;
}

function renderStats() {
    $("total-revenue").textContent = getRevenue() + " €";
    $("monthly-revenue").textContent = getMonthlyRevenue() + " €";

    $("completed-count").textContent =
        getCompletedRequests().length;

    $("pending-count").textContent =
        requests.filter(item => item.status === "pending").length;

    $("booked-count").textContent =
        requests.filter(item => item.status === "confirmed").length;
}

function renderAnalytics() {
    const chart = $("revenue-chart");
    const serviceContainer = $("service-analytics");

    if (!chart || !serviceContainer) return;

    chart.innerHTML = "";
    serviceContainer.innerHTML = "";

    const completed = getCompletedRequests();
    const today = new Date();

    const days = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);

        const dateKey = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        const count = completed.filter(item =>
            item.date === dateKey
        ).length;

        days.push({
            label: date.toLocaleDateString("hr-HR", {
                weekday: "short"
            }),
            revenue: count * HAIRCUT_PRICE
        });
    }

    const maxRevenue = Math.max(
        ...days.map(day => day.revenue),
        HAIRCUT_PRICE
    );

    days.forEach(day => {
        const column = document.createElement("div");
        column.className = "chart-day";

        const value = document.createElement("span");
        value.className = "chart-value";
        value.textContent = day.revenue + " €";

        const area = document.createElement("div");
        area.className = "chart-bar-area";

        const bar = document.createElement("div");
        bar.className = "chart-bar";
        bar.style.height =
            Math.max(4, day.revenue / maxRevenue * 130) + "px";

        const label = document.createElement("span");
        label.className = "chart-label";
        label.textContent = day.label;

        area.appendChild(bar);
        column.append(value, area, label);
        chart.appendChild(column);
    });

    const services = ["Muško šišanje", "Fade"];

    services.forEach(service => {
        const count = completed.filter(item =>
            item.service === service
        ).length;

        const percentage = completed.length
            ? count / completed.length * 100
            : 0;

        const row = document.createElement("div");
        row.className = "service-analytic";

        const top = document.createElement("div");
        top.className = "service-analytic-top";

        const name = document.createElement("span");
        name.textContent = service;

        const number = document.createElement("span");
        number.textContent = count + " odrađenih";

        top.append(name, number);

        const progress = document.createElement("div");
        progress.className = "service-progress";

        const fill = document.createElement("div");
        fill.className = "service-progress-fill";
        fill.style.width = percentage + "%";

        progress.appendChild(fill);
        row.append(top, progress);
        serviceContainer.appendChild(row);
    });
}

/* Prošireni popis potvrđenih rezervacija */

function renderConfirmed() {
    const container = $("confirmed-list");
    container.innerHTML = "";

    const list = requests.filter(item =>
        item.status === "confirmed" ||
        item.status === "completed"
    );

    if (!list.length) {
        container.innerHTML =
            '<p class="empty-message">Još nema rezervacija.</p>';
        return;
    }

    list.forEach(request => {
        const item = document.createElement("div");
        item.className = "admin-item";

        const details = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = request.name;

        const info = document.createElement("p");
        info.textContent =
            `${request.service} · ${formatDate(request.date)} · ${request.time} · ${request.phone}`;

        const status = document.createElement("p");
        status.textContent =
            request.status === "completed"
                ? "Odrađeno · 5 € zarade"
                : "Potvrđeno · Čeka se šišanje";

        details.append(title, info, status);

        const actions = document.createElement("div");
        actions.className = "admin-actions";

        if (request.status === "confirmed") {
            const done = document.createElement("button");
            done.textContent = "Označi kao odrađeno";
            done.addEventListener("click", () =>
                markCompleted(request.id)
            );
            actions.appendChild(done);

            const cancel = document.createElement("button");
            cancel.textContent = "Otkaži";
            cancel.addEventListener("click", () =>
                cancelBooking(request.id)
            );
            actions.appendChild(cancel);
        }

        item.append(details, actions);
        container.appendChild(item);
    });
}

/* Nadograđeni glavni prikaz */

function renderAll() {
    renderBookingDates();

    if (sessionStorage.getItem("jakov_admin") === "true") {
        renderStats();
        renderSlots();
        renderRequests();
        renderConfirmed();
        renderAnalytics();
    }
}

renderAll();


