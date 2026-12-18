
const SUPABASE_URL = "https://wizicwluxolotwzyjcwm.supabase.co";
const SUPABASE_KEY = "sb_publishable_U1p9ES6z8Ked2rXWAtHFuw_xaAD5itg";

const EMAIL_SERVICE = "service_f3350qr";
const EMAIL_TEMPLATE = "template_1shdhxc";
const EMAIL_CONFIRMATION_TEMPLATE = "template_ypskw6l";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);

let slots = [];
let bookings = [];
let isAdmin = false;
let refreshTimer = null;
let galleryPhotos = [];
let lightboxIndex = 0;

const prices = {
    "Šišanje gore": 5,
    "Fade": 5,
    "Šišanje gore + fade": 7
};

function formatDate(date) {
    return new Date(date + "T00:00:00").toLocaleDateString("hr-HR");
}

function formatTime(time) {
    return String(time).slice(0, 5);
}

function showMessage(id, message) {
    const element = $(id);
    if (element) element.textContent = message;
}

function setButton(button, text, disabled) {
    if (!button) return;
    button.textContent = text;
    button.disabled = disabled;
}

/* UČITAVANJE PODATAKA */

async function loadSlots() {
    const { data, error } = await sb
        .from("slots")
        .select("*")
        .order("slot_date")
        .order("slot_time");

    if (error) {
        console.error("Greška pri učitavanju termina:", error);
        return;
    }

    slots = data || [];
    renderBookingDates();

    if (isAdmin) renderAdmin();
}

async function loadBookings() {
    if (!isAdmin) return;

    const { data, error } = await sb
        .from("bookings")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Greška pri učitavanju rezervacija:", error);
        return;
    }

    bookings = data || [];
    renderAdmin();
}

async function refreshData() {
    await loadSlots();

    if (isAdmin) {
        await loadBookings();
    }
}

/* JAVNI ODABIR TERMINA */

function renderBookingDates() {
    const dateSelect = $("date");
    if (!dateSelect) return;

    const selectedDate = dateSelect.value;

    dateSelect.innerHTML = '<option value="">Odaberi datum</option>';

    const freeSlots = slots
        .filter(slot => slot.status === "free")
        .sort((a, b) =>
            (a.slot_date + a.slot_time).localeCompare(
                b.slot_date + b.slot_time
            )
        );

    const dates = [...new Set(freeSlots.map(slot => slot.slot_date))];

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
    const dateSelect = $("date");
    const timeSelect = $("time");

    if (!dateSelect || !timeSelect) return;

    const selectedTime = timeSelect.value;
    const date = dateSelect.value;

    timeSelect.innerHTML = '<option value="">Odaberi vrijeme</option>';

    slots
        .filter(slot =>
            slot.slot_date === date &&
            slot.status === "free"
        )
        .sort((a, b) => a.slot_time.localeCompare(b.slot_time))
        .forEach(slot => {
            const option = document.createElement("option");
            option.value = formatTime(slot.slot_time);
            option.textContent = formatTime(slot.slot_time);
            timeSelect.appendChild(option);
        });

    if ([...timeSelect.options].some(option => option.value === selectedTime)) {
        timeSelect.value = selectedTime;
    }
}

if ($("date")) {
    $("date").addEventListener("change", renderBookingTimes);
}

/* SLANJE REZERVACIJE */

if ($("booking-form")) {
    $("booking-form").addEventListener("submit", async function(event) {
        event.preventDefault();

        const form = this;
        const button = form.querySelector('button[type="submit"]');

        const name = $("client-name")?.value.trim();
        const phone = $("client-phone")?.value.trim();
        const email = $("client-email")?.value.trim();
        const service = $("service")?.value;
        const date = $("date")?.value;
        const time = $("time")?.value;

        if (!name || !phone || !email || !service || !date || !time) {
            showMessage("booking-message", "Popuni sva polja.");
            return;
        }

        const emailInput = $("client-email");

        if (emailInput && !emailInput.checkValidity()) {
            showMessage("booking-message", "Upiši ispravnu e-mail adresu.");
            emailInput.focus();
            return;
        }

        const slot = slots.find(item =>
            item.slot_date === date &&
            formatTime(item.slot_time) === time &&
            item.status === "free"
        );

        if (!slot) {
            showMessage(
                "booking-message",
                "Termin više nije slobodan. Odaberi drugi."
            );
            await refreshData();
            return;
        }

        setButton(button, "SLANJE U TIJEKU...", true);

        try {
            const { error } = await sb.rpc("create_booking", {
                p_slot_id: slot.id,
                p_name: name,
                p_phone: phone,
                p_service: service,
                p_email: email
            });

            if (error) throw error;

            let emailSent = true;

            if (typeof emailjs !== "undefined") {
                try {
                    await emailjs.send(
                        EMAIL_SERVICE,
                        EMAIL_TEMPLATE,
                        {
                            name,
                            phone,
                            service,
                            date: formatDate(date),
                            time
                        }
                    );
                } catch (emailError) {
                    emailSent = false;
                    console.error("EmailJS greška:", emailError);
                }
            } else {
                emailSent = false;
            }

            form.reset();
            await refreshData();

            showMessage(
                "booking-message",
                emailSent
                    ? "Zahtjev je poslan! Jakov će potvrditi termin."
                    : "Zahtjev je spremljen. E-mail obavijest Jakovu nije poslana."
            );

        } catch (error) {
            console.error("Greška rezervacije:", error);

            showMessage(
                "booking-message",
                error.message?.includes("više nije slobodan")
                    ? "Termin je upravo zauzet. Odaberi drugi."
                    : "Slanje nije uspjelo. Pokušaj ponovno."
            );

            await refreshData();

        } finally {
            setButton(button, "POŠALJI ZAHTJEV", false);
        }
    });
}

/* ADMIN PRIJAVA */

async function checkAdminSession() {
    const { data } = await sb.auth.getSession();

    if (!data.session) {
        isAdmin = false;
        return false;
    }

    const { data: allowed, error } = await sb.rpc("is_admin");

    if (error || !allowed) {
        console.error("Provjera admin računa:", error);
        await sb.auth.signOut();
        isAdmin = false;
        return false;
    }

    isAdmin = true;
    return true;
}

if ($("admin-open")) {
    $("admin-open").addEventListener("click", () => {
        window.location.href = "admin.html";
    });
}

if ($("login-form")) {
    $("login-form").addEventListener("submit", async function(event) {
        event.preventDefault();

        const email = $("admin-email")?.value.trim();
        const password = $("admin-password")?.value;
        const button = this.querySelector('button[type="submit"]');

        if (!email || !password) {
            showMessage("login-error", "Upiši e-mail i lozinku.");
            return;
        }

        setButton(button, "PRIJAVA...", true);

        try {
            const { error } = await sb.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw error;

            const validAdmin = await checkAdminSession();

            if (!validAdmin) {
                showMessage("login-error", "Ovaj račun nema administratorske ovlasti.");
                return;
            }

            showMessage("login-error", "");
            await openDashboard();

        } catch (error) {
            console.error("Greška prijave:", error);
            showMessage("login-error", "Pogrešan e-mail ili lozinka.");

        } finally {
            setButton(button, "PRIJAVI SE", false);
        }
    });
}

async function openDashboard() {
    isAdmin = true;

    if ($("admin-login")) $("admin-login").hidden = true;
    if ($("admin-dashboard")) $("admin-dashboard").hidden = false;

    await refreshData();
}

if ($("logout-button")) {
    $("logout-button").addEventListener("click", async () => {
        await sb.auth.signOut();

        isAdmin = false;
        bookings = [];

        if ($("admin-dashboard")) $("admin-dashboard").hidden = true;
        if ($("admin-login")) $("admin-login").hidden = false;
    });
}

/* DODAVANJE TERMINA */

if ($("slot-form")) {
    $("slot-form").addEventListener("submit", async function(event) {
        event.preventDefault();

        if (!isAdmin) {
            alert("Niste prijavljeni kao administrator.");
            return;
        }

        const date = $("slot-date").value;
        const time = $("slot-time").value;

        if (!date || !time) {
            alert("Odaberite datum i vrijeme.");
            return;
        }

        const button = this.querySelector('button[type="submit"]');
        setButton(button, "SPREMANJE...", true);

        try {
            const { data, error } = await sb
                .from("slots")
                .insert({
                    slot_date: date,
                    slot_time: time,
                    status: "free"
                })
                .select();

            if (error) {
                console.error("SUPABASE GREŠKA:", error);

                alert(
                    "Greška pri dodavanju termina.\n\n" +
                    "Poruka: " + error.message +
                    "\nKod: " + error.code +
                    "\nDetalji: " + (error.details || "Nema detalja") +
                    "\nSavjet: provjeri administratorske dozvole."
                );

                return;
            }

            console.log("Uspješno dodan termin:", data);

            this.reset();
            await refreshData();

            alert("Termin je uspješno dodan.");

        } catch (error) {
            console.error("Neočekivana greška:", error);
            alert("Greška: " + error.message);

        } finally {
            setButton(button, "DODAJ TERMIN", false);
        }
    });
}

/* BRISANJE TERMINA */

async function deleteSlot(id) {
    const { error } = await sb
        .from("slots")
        .delete()
        .eq("id", id)
        .eq("status", "free");

    if (error) {
        console.error("Greška brisanja termina:", error);
        alert("Termin nije moguće obrisati: " + error.message);
        return;
    }

    await refreshData();
}

/* ZAHTJEVI I REZERVACIJE */

async function updateBookingStatus(booking, bookingStatus, slotStatus) {
    const { error: bookingError } = await sb
        .from("bookings")
        .update({ status: bookingStatus })
        .eq("id", booking.id);

    if (bookingError) {
        console.error("Greška rezervacije:", bookingError);
        alert("Greška pri promjeni rezervacije: " + bookingError.message);
        return false;
    }

    const { error: slotError } = await sb
        .from("slots")
        .update({ status: slotStatus })
        .eq("id", booking.slot_id);

    if (slotError) {
        console.error("Greška termina:", slotError);
        alert("Rezervacija je ažurirana, ali termin nije: " + slotError.message);
        await refreshData();
        return false;
    }

    await refreshData();
    return true;
}

async function sendCustomerConfirmation(booking) {
    if (!booking.email) {
        alert("Rezervacija je potvrđena, ali kupac nema spremljenu e-mail adresu.");
        return;
    }

    if (typeof emailjs === "undefined") {
        alert("Rezervacija je potvrđena, ali EmailJS nije učitan.");
        return;
    }

    const slot = slots.find(item => item.id === booking.slot_id);

    if (!slot) {
        alert("Rezervacija je potvrđena, ali datum termina nije pronađen.");
        return;
    }

    try {
        await emailjs.send(
            EMAIL_SERVICE,
            EMAIL_CONFIRMATION_TEMPLATE,
            {
                to_email: booking.email,
                name: booking.name,
                service: booking.service,
                date: formatDate(slot.slot_date),
                time: formatTime(slot.slot_time)
            }
        );

        alert("Rezervacija je potvrđena. Kupcu je poslana e-mail potvrda.");

    } catch (error) {
        console.error("Greška slanja potvrde kupcu:", error);
        alert(
            "Rezervacija je potvrđena, ali e-mail kupcu nije poslan. " +
            "Provjeri EmailJS postavke."
        );
    }
}

async function confirmRequest(id) {
    const booking = bookings.find(item => item.id === id);
    if (!booking || booking.status !== "pending") return;

    const updated = await updateBookingStatus(booking, "confirmed", "booked");

    if (updated) {
        await sendCustomerConfirmation(booking);
    }
}

async function rejectRequest(id) {
    const booking = bookings.find(item => item.id === id);
    if (!booking || booking.status !== "pending") return;

    await updateBookingStatus(booking, "rejected", "free");
}

async function cancelBooking(id) {
    const booking = bookings.find(item => item.id === id);
    if (!booking || booking.status !== "confirmed") return;

    await updateBookingStatus(booking, "cancelled", "free");
}

async function markCompleted(id) {
    const booking = bookings.find(item => item.id === id);
    if (!booking || booking.status !== "confirmed") return;

    await updateBookingStatus(booking, "completed", "completed");
}

/* ADMIN PRIKAZ */

function createAdminItem(titleText, infoText, statusText) {
    const item = document.createElement("div");
    item.className = "admin-item";

    const details = document.createElement("div");

    const title = document.createElement("strong");
    title.textContent = titleText;

    const info = document.createElement("p");
    info.textContent = infoText;

    details.append(title, info);

    if (statusText) {
        const status = document.createElement("p");
        status.textContent = statusText;
        details.appendChild(status);
    }

    item.appendChild(details);

    return { item, details };
}

function addAction(container, label, callback) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", callback);
    container.appendChild(button);
}

function renderSlots() {
    const container = $("slots-list");
    if (!container) return;

    container.innerHTML = "";

    if (!slots.length) {
        container.innerHTML = '<p class="empty-message">Još nema termina.</p>';
        return;
    }

    slots.forEach(slot => {
        const statusText = {
            free: "Slobodan",
            pending: "Na čekanju",
            booked: "Rezerviran",
            completed: "Odrađeno"
        }[slot.status] || slot.status;

        const { item } = createAdminItem(
            `${formatDate(slot.slot_date)} · ${formatTime(slot.slot_time)}`,
            statusText
        );

        if (slot.status === "free") {
            const actions = document.createElement("div");
            actions.className = "admin-actions";

            addAction(actions, "Obriši", () => deleteSlot(slot.id));
            item.appendChild(actions);
        }

        container.appendChild(item);
    });
}

function renderRequests() {
    const container = $("requests-list");
    if (!container) return;

    container.innerHTML = "";

    const pending = bookings.filter(item => item.status === "pending");

    if (!pending.length) {
        container.innerHTML = '<p class="empty-message">Nema novih zahtjeva.</p>';
        return;
    }

    pending.forEach(booking => {
        const slot = slots.find(item => item.id === booking.slot_id);

        const info = slot
            ? `${booking.service} · ${formatDate(slot.slot_date)} · ${formatTime(slot.slot_time)} · ${booking.phone} · ${booking.email || "Nema e-maila"}`
            : `${booking.service} · ${booking.phone} · ${booking.email || "Nema e-maila"}`;

        const { item } = createAdminItem(booking.name, info);

        const actions = document.createElement("div");
        actions.className = "admin-actions";

        addAction(actions, "Potvrdi", () => confirmRequest(booking.id));
        addAction(actions, "Odbij", () => rejectRequest(booking.id));

        item.appendChild(actions);
        container.appendChild(item);
    });
}

function renderConfirmed() {
    const container = $("confirmed-list");
    if (!container) return;

    container.innerHTML = "";

    const list = bookings.filter(item =>
        ["confirmed", "completed"].includes(item.status)
    );

    if (!list.length) {
        container.innerHTML = '<p class="empty-message">Još nema rezervacija.</p>';
        return;
    }

    list.forEach(booking => {
        const slot = slots.find(item => item.id === booking.slot_id);

        const info = slot
            ? `${booking.service} · ${formatDate(slot.slot_date)} · ${formatTime(slot.slot_time)} · ${booking.phone} · ${booking.email || "Nema e-maila"}`
            : `${booking.service} · ${booking.phone} · ${booking.email || "Nema e-maila"}`;

        const status = booking.status === "completed"
            ? "Odrađeno"
            : "Potvrđeno · Čeka se šišanje";

        const { item } = createAdminItem(booking.name, info, status);

        const actions = document.createElement("div");
        actions.className = "admin-actions";

        if (booking.status === "confirmed") {
            addAction(actions, "Označi kao odrađeno", () =>
                markCompleted(booking.id)
            );

            addAction(actions, "Otkaži", () =>
                cancelBooking(booking.id)
            );
        }

        item.appendChild(actions);
        container.appendChild(item);
    });
}

/* STATISTIKA */

function getCompletedBookings() {
    return bookings.filter(item => item.status === "completed");
}

function getRevenue(list) {
    return list.reduce((total, item) => {
        return total + (prices[item.service] || 0);
    }, 0);
}

function renderStats() {
    const completed = getCompletedBookings();
    const now = new Date();

    const monthly = completed.filter(item => {
        const slot = slots.find(s => s.id === item.slot_id);
        if (!slot) return false;

        const date = new Date(slot.slot_date + "T12:00:00");

        return date.getMonth() === now.getMonth() &&
            date.getFullYear() === now.getFullYear();
    });

    if ($("total-revenue")) {
        $("total-revenue").textContent = getRevenue(completed) + " €";
    }

    if ($("monthly-revenue")) {
        $("monthly-revenue").textContent = getRevenue(monthly) + " €";
    }

    if ($("completed-count")) {
        $("completed-count").textContent = completed.length;
    }

    if ($("pending-count")) {
        $("pending-count").textContent =
            bookings.filter(item => item.status === "pending").length;
    }

    if ($("booked-count")) {
        $("booked-count").textContent =
            bookings.filter(item => item.status === "confirmed").length;
    }
}

function renderAnalytics() {
    const chart = $("revenue-chart");
    const serviceContainer = $("service-analytics");

    if (!chart || !serviceContainer) return;

    chart.innerHTML = "";
    serviceContainer.innerHTML = "";

    const completed = getCompletedBookings();
    const today = new Date();
    const days = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);

        const key = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        const dayBookings = completed.filter(booking => {
            const slot = slots.find(s => s.id === booking.slot_id);
            return slot && slot.slot_date === key;
        });

        days.push({
            label: date.toLocaleDateString("hr-HR", { weekday: "short" }),
            revenue: getRevenue(dayBookings)
        });
    }

    const maxRevenue = Math.max(...days.map(day => day.revenue), 7);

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
        bar.style.height = Math.max(4, day.revenue / maxRevenue * 130) + "px";

        const label = document.createElement("span");
        label.className = "chart-label";
        label.textContent = day.label;

        area.appendChild(bar);
        column.append(value, area, label);
        chart.appendChild(column);
    });

    Object.entries(prices).forEach(([service, price]) => {
        const count = completed.filter(item => item.service === service).length;
        const percentage = completed.length ? count / completed.length * 100 : 0;

        const row = document.createElement("div");
        row.className = "service-analytic";

        const top = document.createElement("div");
        top.className = "service-analytic-top";

        const name = document.createElement("span");
        name.textContent = service;

        const number = document.createElement("span");
        number.textContent = `${count} odrađenih · ${price} €`;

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

function renderAdmin() {
    if (!isAdmin) return;

    renderSlots();
    renderRequests();
    renderConfirmed();
    renderStats();
    renderAnalytics();
    renderGalleryAdmin();
}


/* GALERIJA */

const GALLERY_BUCKET = "gallery";
const GALLERY_TABLE = "gallery_photos";
const MAX_GALLERY_PHOTOS = 10;
const MAX_GALLERY_FILE_SIZE = 5 * 1024 * 1024;

async function loadGallery() {
    const { data, error } = await sb
        .from(GALLERY_TABLE)
        .select("id, storage_path, alt_text, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Greška pri učitavanju galerije:", error);
        const grid = $("gallery-grid");
        if (grid) grid.innerHTML = '<p class="gallery-empty">Galerija trenutačno nije dostupna.</p>';
        return;
    }

    galleryPhotos = (data || []).map(photo => {
        const { data: urlData } = sb.storage.from(GALLERY_BUCKET).getPublicUrl(photo.storage_path);
        return { ...photo, publicUrl: urlData.publicUrl };
    });

    renderGallery();
    if (isAdmin) renderGalleryAdmin();
}

function renderGallery() {
    const grid = $("gallery-grid");
    if (!grid) return;

    grid.innerHTML = "";

    if (!galleryPhotos.length) {
        grid.innerHTML = '<p class="gallery-empty">Fotografije će uskoro biti dodane.</p>';
        return;
    }

    galleryPhotos.forEach((photo, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "gallery-item";
        button.setAttribute("aria-label", `Otvori fotografiju ${index + 1}`);

        const image = document.createElement("img");
        image.src = photo.publicUrl;
        image.alt = photo.alt_text || `Jakov BarberShop, rad ${index + 1}`;
        image.loading = "lazy";
        image.decoding = "async";

        const overlay = document.createElement("span");
        overlay.className = "gallery-item-overlay";
        overlay.textContent = "Pogledaj fotografiju";

        button.append(image, overlay);
        button.addEventListener("click", () => openLightbox(index));
        grid.appendChild(button);
    });
}

function openLightbox(index) {
    if (!galleryPhotos.length) return;
    lightboxIndex = (index + galleryPhotos.length) % galleryPhotos.length;

    const lightbox = $("gallery-lightbox");
    const image = $("lightbox-image");
    if (!lightbox || !image) return;

    image.src = galleryPhotos[lightboxIndex].publicUrl;
    image.alt = galleryPhotos[lightboxIndex].alt_text || "Fotografija iz galerije";
    if ($("lightbox-counter")) {
        $("lightbox-counter").textContent = `${lightboxIndex + 1} / ${galleryPhotos.length}`;
    }

    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.classList.add("lightbox-open");
}

function closeLightbox() {
    const lightbox = $("gallery-lightbox");
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lightbox-open");
}

function moveLightbox(direction) {
    if (!galleryPhotos.length) return;
    openLightbox(lightboxIndex + direction);
}

if ($("lightbox-close")) $("lightbox-close").addEventListener("click", closeLightbox);
if ($("lightbox-prev")) $("lightbox-prev").addEventListener("click", () => moveLightbox(-1));
if ($("lightbox-next")) $("lightbox-next").addEventListener("click", () => moveLightbox(1));
if ($("gallery-lightbox")) {
    $("gallery-lightbox").addEventListener("click", event => {
        if (event.target === $("gallery-lightbox")) closeLightbox();
    });
}
document.addEventListener("keydown", event => {
    if (!$("gallery-lightbox")?.classList.contains("is-open")) return;
    if (event.key === "Escape") closeLightbox();
    if (event.key === "ArrowLeft") moveLightbox(-1);
    if (event.key === "ArrowRight") moveLightbox(1);
});

function renderGalleryAdmin() {
    const list = $("gallery-admin-list");
    const count = $("gallery-admin-count");
    const uploadButton = $("gallery-upload-button");
    if (!list) return;

    if (count) count.textContent = `${galleryPhotos.length} / ${MAX_GALLERY_PHOTOS} fotografija`;
    if (uploadButton) uploadButton.disabled = galleryPhotos.length >= MAX_GALLERY_PHOTOS;

    list.innerHTML = "";
    if (!galleryPhotos.length) {
        list.innerHTML = '<p class="empty-message">Galerija je prazna.</p>';
        return;
    }

    galleryPhotos.forEach(photo => {
        const item = document.createElement("div");
        item.className = "gallery-admin-item";

        const image = document.createElement("img");
        image.src = photo.publicUrl;
        image.alt = photo.alt_text || "Fotografija galerije";

        const details = document.createElement("div");
        details.className = "gallery-admin-details";
        const title = document.createElement("strong");
        title.textContent = photo.alt_text || "Fotografija bez opisa";
        const date = document.createElement("span");
        date.textContent = new Date(photo.created_at).toLocaleDateString("hr-HR");
        details.append(title, date);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "gallery-delete-button";
        remove.textContent = "Obriši";
        remove.addEventListener("click", () => deleteGalleryPhoto(photo));

        item.append(image, details, remove);
        list.appendChild(item);
    });
}

if ($("gallery-upload-form")) {
    $("gallery-upload-form").addEventListener("submit", async function(event) {
        event.preventDefault();

        if (!isAdmin) {
            showMessage("gallery-admin-message", "Za dodavanje fotografija potrebna je administratorska prijava.");
            return;
        }

        const fileInput = $("gallery-file");
        const file = fileInput?.files?.[0];
        const altText = $("gallery-alt")?.value.trim() || "";

        if (!file) {
            showMessage("gallery-admin-message", "Odaberi fotografiju.");
            return;
        }

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            showMessage("gallery-admin-message", "Podržani su JPG, PNG i WEBP formati.");
            return;
        }

        if (file.size > MAX_GALLERY_FILE_SIZE) {
            showMessage("gallery-admin-message", "Fotografija mora biti manja od 5 MB.");
            return;
        }

        if (galleryPhotos.length >= MAX_GALLERY_PHOTOS) {
            showMessage("gallery-admin-message", "Galerija već sadrži 10 fotografija.");
            return;
        }

        const button = $("gallery-upload-button");
        setButton(button, "UČITAVANJE...", true);

        const extension = file.type === "image/png" ? "png" :
            file.type === "image/webp" ? "webp" : "jpg";
        const storagePath = `${crypto.randomUUID()}.${extension}`;

        try {
            const { error: uploadError } = await sb.storage
                .from(GALLERY_BUCKET)
                .upload(storagePath, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                });

            if (uploadError) throw uploadError;

            const { error: insertError } = await sb
                .from(GALLERY_TABLE)
                .insert({
                    storage_path: storagePath,
                    alt_text: altText || null
                });

            if (insertError) {
                await sb.storage.from(GALLERY_BUCKET).remove([storagePath]);
                throw insertError;
            }

            this.reset();
            showMessage("gallery-admin-message", "Fotografija je dodana u galeriju.");
            await loadGallery();
        } catch (error) {
            console.error("Greška pri dodavanju fotografije:", error);
            showMessage("gallery-admin-message", error.message || "Fotografiju nije moguće dodati.");
        } finally {
            setButton(button, "DODAJ U GALERIJU", false);
            if (galleryPhotos.length >= MAX_GALLERY_PHOTOS && button) button.disabled = true;
        }
    });
}

async function deleteGalleryPhoto(photo) {
    if (!isAdmin) return;
    if (!confirm("Želiš li obrisati ovu fotografiju iz galerije?")) return;

    const { error: deleteRowError } = await sb
        .from(GALLERY_TABLE)
        .delete()
        .eq("id", photo.id);

    if (deleteRowError) {
        console.error("Greška brisanja fotografije:", deleteRowError);
        alert("Fotografiju nije moguće obrisati: " + deleteRowError.message);
        return;
    }

    const { error: deleteFileError } = await sb.storage
        .from(GALLERY_BUCKET)
        .remove([photo.storage_path]);

    if (deleteFileError) {
        console.error("Greška brisanja datoteke:", deleteFileError);
        alert("Zapis je obrisan, ali datoteku nije moguće ukloniti iz Storagea: " + deleteFileError.message);
    }

    await loadGallery();
}

/* POČETNO UČITAVANJE */

async function initialize() {
    const now = new Date();
    const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");

    if ($("slot-date")) $("slot-date").min = today;

    await loadSlots();
    await loadGallery();

    const adminPage = Boolean($("admin-login") || $("admin-dashboard"));

    if (adminPage) {
        const validAdmin = await checkAdminSession();

        if (validAdmin) {
            await openDashboard();
        } else {
            if ($("admin-login")) $("admin-login").hidden = false;
            if ($("admin-dashboard")) $("admin-dashboard").hidden = true;
        }
    }

    if (refreshTimer) clearInterval(refreshTimer);

    refreshTimer = setInterval(async () => {
        await refreshData();
    }, 10000);
}

initialize();
