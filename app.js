const currencyRates = {
  GBP: 1,
  USD: 1.27,
  EUR: 1.17,
  JPY: 197.4,
};

const elements = {
  screens: {
    auth: document.getElementById("authPage"),
    home: document.getElementById("homePage"),
    planner: document.getElementById("plannerPage"),
    trip: document.getElementById("tripPage"),
  },
  showLoginBtn: document.getElementById("showLoginBtn"),
  showSignupBtn: document.getElementById("showSignupBtn"),
  loginForm: document.getElementById("loginForm"),
  signupForm: document.getElementById("signupForm"),
  authFeedback: document.getElementById("authFeedback"),
  loginEmail: document.getElementById("loginEmail"),
  loginPassword: document.getElementById("loginPassword"),
  signupName: document.getElementById("signupName"),
  signupEmail: document.getElementById("signupEmail"),
  signupPassword: document.getElementById("signupPassword"),
  welcomeTitle: document.getElementById("welcomeTitle"),
  savedTripCount: document.getElementById("savedTripCount"),
  lastDestination: document.getElementById("lastDestination"),
  savedTripsList: document.getElementById("savedTripsList"),
  newTripBtn: document.getElementById("newTripBtn"),
  logoutBtn: document.getElementById("logoutBtn"),
  backHomeBtn: document.getElementById("backHomeBtn"),
  tripHomeBtn: document.getElementById("tripHomeBtn"),
  generateBtn: document.getElementById("generateBtn"),
  plannerFeedback: document.getElementById("plannerFeedback"),
  destinationInput: document.getElementById("destinationInput"),
  startDateInput: document.getElementById("startDateInput"),
  endDateInput: document.getElementById("endDateInput"),
  budgetInput: document.getElementById("budgetInput"),
  currencySelect: document.getElementById("currencySelect"),
  foodRange: document.getElementById("foodRange"),
  cultureRange: document.getElementById("cultureRange"),
  natureRange: document.getElementById("natureRange"),
  nightlifeRange: document.getElementById("nightlifeRange"),
  foodRangeValue: document.getElementById("foodRangeValue"),
  cultureRangeValue: document.getElementById("cultureRangeValue"),
  natureRangeValue: document.getElementById("natureRangeValue"),
  nightlifeRangeValue: document.getElementById("nightlifeRangeValue"),
  tripStatus: document.getElementById("tripStatus"),
  dayPickerDialog: document.getElementById("dayPickerDialog"),
  dayPickerForm: document.getElementById("dayPickerForm"),
  dayPickerPrompt: document.getElementById("dayPickerPrompt"),
  dayPickerSelect: document.getElementById("dayPickerSelect"),
  dayPickerCancelBtn: document.getElementById("dayPickerCancelBtn"),
  tripPageTitle: document.getElementById("tripPageTitle"),
  tripDestination: document.getElementById("tripDestination"),
  tripLength: document.getElementById("tripLength"),
  weatherSummary: document.getElementById("weatherSummary"),
  budgetTotal: document.getElementById("budgetTotal"),
  recommendationsList: document.getElementById("recommendationsList"),
  weatherList: document.getElementById("weatherList"),
  itineraryList: document.getElementById("itineraryList"),
  budgetBreakdown: document.getElementById("budgetBreakdown"),
  routeSummary: document.getElementById("routeSummary"),
  saveTripBtn: document.getElementById("saveTripBtn"),
  exportBtn: document.getElementById("exportBtn"),
};

const state = {
  account: null,
  savedTrips: [],
  activeTrip: null,
  authMode: "login",
  pendingRecommendationName: null,
  map: null,
  mapMarkers: [],
  routeLine: null,
};

async function init() {
  seedPlannerForm();
  bindEvents();
  initMap();
  syncRangeValues();

  try {
    const payload = await apiFetch("/api/auth/session");
    state.account = sanitizeUser(payload.user);
    if (state.account) {
      await refreshTrips();
      showScreen("home");
      renderHome();
    } else {
      showScreen("auth");
    }
  } catch {
    showScreen("auth");
  }
}

function bindEvents() {
  elements.showLoginBtn.addEventListener("click", () => setAuthMode("login"));
  elements.showSignupBtn.addEventListener("click", () => setAuthMode("signup"));
  elements.loginForm.addEventListener("submit", handleLogin);
  elements.signupForm.addEventListener("submit", handleSignup);
  elements.newTripBtn.addEventListener("click", () => {
    seedPlannerForm();
    setFeedback(elements.plannerFeedback, "");
    showScreen("planner");
  });
  elements.logoutBtn.addEventListener("click", logout);
  elements.backHomeBtn.addEventListener("click", () => showScreen("home"));
  elements.tripHomeBtn.addEventListener("click", async () => {
    await refreshTrips();
    renderHome();
    showScreen("home");
  });
  elements.generateBtn.addEventListener("click", generateTrip);
  elements.saveTripBtn.addEventListener("click", () => saveCurrentTrip(false));
  elements.exportBtn.addEventListener("click", exportTrip);
  elements.savedTripsList.addEventListener("click", handleSavedTripClick);
  elements.recommendationsList.addEventListener("click", handleRecommendationClick);
  elements.itineraryList.addEventListener("click", handleItineraryClick);
  elements.itineraryList.addEventListener("submit", handleManualPlanSubmit);
  elements.dayPickerForm.addEventListener("submit", handleDayPickerSubmit);
  elements.dayPickerCancelBtn.addEventListener("click", closeDayPicker);

  [
    elements.loginEmail,
    elements.loginPassword,
    elements.signupName,
    elements.signupEmail,
    elements.signupPassword,
    elements.destinationInput,
    elements.startDateInput,
    elements.endDateInput,
    elements.budgetInput,
  ].forEach((input) => {
    input.addEventListener("input", () => {
      clearInputError(input);
      setFeedback(elements.authFeedback, "");
      setFeedback(elements.plannerFeedback, "");
    });
  });

  [
    [elements.foodRange, elements.foodRangeValue],
    [elements.cultureRange, elements.cultureRangeValue],
    [elements.natureRange, elements.natureRangeValue],
    [elements.nightlifeRange, elements.nightlifeRangeValue],
  ].forEach(([range, label]) => {
    range.addEventListener("input", () => {
      label.textContent = range.value;
    });
  });
}

async function handleLogin(event) {
  event.preventDefault();
  const email = elements.loginEmail.value.trim();
  const password = elements.loginPassword.value;
  clearInputError(elements.loginEmail);
  clearInputError(elements.loginPassword);

  if (!email || !password) {
    if (!email) setInputError(elements.loginEmail);
    if (!password) setInputError(elements.loginPassword);
    setFeedback(elements.authFeedback, "Please enter your email and password.", "error");
    return;
  }

  try {
    const payload = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    state.account = sanitizeUser(payload.user);
    await refreshTrips();
    elements.loginForm.reset();
    showScreen("home");
    renderHome();
    setFeedback(elements.authFeedback, "Welcome back. Your trips were loaded from the server.", "success");
  } catch (error) {
    setFeedback(elements.authFeedback, error.message, "error");
  }
}

async function handleSignup(event) {
  event.preventDefault();
  const name = elements.signupName.value.trim();
  const email = elements.signupEmail.value.trim();
  const password = elements.signupPassword.value;

  [elements.signupName, elements.signupEmail, elements.signupPassword].forEach(clearInputError);

  if (!name || !email || !password) {
    if (!name) setInputError(elements.signupName);
    if (!email) setInputError(elements.signupEmail);
    if (!password) setInputError(elements.signupPassword);
    setFeedback(elements.authFeedback, "Please enter your name, email, and password.", "error");
    return;
  }

  try {
    const payload = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    state.account = sanitizeUser(payload.user);
    state.savedTrips = [];
    elements.signupForm.reset();
    showScreen("home");
    renderHome();
    setFeedback(elements.authFeedback, "Account created. Your trips will now save across devices.", "success");
  } catch (error) {
    setFeedback(elements.authFeedback, error.message, "error");
  }
}

async function logout() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Ignore logout cleanup failures and reset the client state anyway.
  }
  state.account = null;
  state.savedTrips = [];
  state.activeTrip = null;
  showScreen("auth");
  setFeedback(elements.authFeedback, "You have been logged out.", "success");
}

function setAuthMode(mode) {
  state.authMode = mode;
  elements.showLoginBtn.classList.toggle("active", mode === "login");
  elements.showSignupBtn.classList.toggle("active", mode === "signup");
  elements.loginForm.classList.toggle("active", mode === "login");
  elements.signupForm.classList.toggle("active", mode === "signup");
  setFeedback(elements.authFeedback, "");
}

function showScreen(screen) {
  Object.entries(elements.screens).forEach(([name, element]) => {
    element.classList.toggle("active", name === screen);
  });

  if (screen === "trip" && state.map) {
    setTimeout(() => state.map.invalidateSize(), 60);
  }
}

function seedPlannerForm() {
  const today = new Date();
  const start = new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000);
  const end = new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000);
  elements.destinationInput.value = "Paris";
  elements.startDateInput.value = start.toISOString().slice(0, 10);
  elements.endDateInput.value = end.toISOString().slice(0, 10);
  elements.budgetInput.value = 1200;
  elements.currencySelect.value = "GBP";
  elements.foodRange.value = 4;
  elements.cultureRange.value = 5;
  elements.natureRange.value = 3;
  elements.nightlifeRange.value = 2;
  syncRangeValues();
}

async function refreshTrips() {
  if (!state.account) {
    state.savedTrips = [];
    return;
  }
  const payload = await apiFetch("/api/trips");
  state.savedTrips = (payload.trips || []).map(sanitizeTrip);
}

function renderHome() {
  const name = state.account?.name || "Traveler";
  elements.welcomeTitle.textContent = `${name}, ready for your next trip?`;
  elements.savedTripCount.textContent = String(state.savedTrips.length);
  elements.lastDestination.textContent = state.savedTrips[0]?.destination || "None yet";
  renderSavedTrips();
}

function renderSavedTrips() {
  clearElement(elements.savedTripsList);
  if (!state.savedTrips.length) {
    elements.savedTripsList.className = "saved-trips empty-state";
    elements.savedTripsList.textContent = "No saved trips yet.";
    return;
  }

  elements.savedTripsList.className = "saved-trips";
  const fragment = document.createDocumentFragment();

  state.savedTrips.forEach((trip) => {
    const card = createElement("article", { className: "saved-trip-card" });
    card.append(
      createElement("div", { className: "saved-trip-meta", text: new Date(trip.savedAt).toLocaleDateString("en-GB") }),
      createElement("h3", { text: trip.destination }),
      createElement("p", { text: `${formatDateLabel(trip.startDate)} to ${formatDateLabel(trip.endDate)}` }),
    );

    const tagRow = createElement("div", { className: "tag-row" });
    tagRow.append(
      createElement("span", { className: "tag", text: trip.currency }),
      createElement("span", {
        className: "tag",
        text: formatCurrency(trip.budgetBreakdown?.total || 0, trip.currency),
      }),
    );

    const actions = createElement("div", { className: "card-actions" });
    actions.append(
      buildActionButton("Open Plan", "small-btn", "open-trip", trip.id),
      buildActionButton("Delete", "small-btn", "delete-trip", trip.id),
    );
    card.append(tagRow, actions);
    fragment.append(card);
  });

  elements.savedTripsList.append(fragment);
}

function initMap() {
  state.map = L.map("map").setView([48.8566, 2.3522], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(state.map);
}

async function generateTrip() {
  const input = validatePlannerForm();
  if (!input) return;

  setGenerateButtonLoading(true);
  setFeedback(elements.tripStatus, "");

  try {
    const payload = await apiFetch("/api/generate-trip", {
      method: "POST",
      body: JSON.stringify(input),
    });
    state.activeTrip = sanitizeTrip(payload.trip);
    renderTrip();
    showScreen("trip");
    setFeedback(elements.tripStatus, "Trip generated by the Python planner. Review it, then save or export.", "success");
  } catch (error) {
    setFeedback(elements.plannerFeedback, error.message, "error");
  } finally {
    setGenerateButtonLoading(false);
  }
}

function validatePlannerForm() {
  const destination = elements.destinationInput.value.trim();
  const startDate = elements.startDateInput.value;
  const endDate = elements.endDateInput.value;
  const budget = Number(elements.budgetInput.value || 0);
  const currency = elements.currencySelect.value;

  [elements.destinationInput, elements.startDateInput, elements.endDateInput, elements.budgetInput].forEach(clearInputError);

  if (!destination || !startDate || !endDate || budget <= 0) {
    if (!destination) setInputError(elements.destinationInput);
    if (!startDate) setInputError(elements.startDateInput);
    if (!endDate) setInputError(elements.endDateInput);
    if (budget <= 0) setInputError(elements.budgetInput);
    setFeedback(elements.plannerFeedback, "Please enter the destination, dates, and a positive total budget.", "error");
    return null;
  }

  const tripDays = getTripDays(startDate, endDate);
  if (tripDays <= 0) {
    setInputError(elements.startDateInput);
    setInputError(elements.endDateInput);
    setFeedback(elements.plannerFeedback, "End date must be the same day or later than the start date.", "error");
    return null;
  }

  return {
    destination,
    startDate,
    endDate,
    budget,
    currency,
    preferences: {
      food: Number(elements.foodRange.value),
      culture: Number(elements.cultureRange.value),
      nature: Number(elements.natureRange.value),
      nightlife: Number(elements.nightlifeRange.value),
    },
  };
}

function getTripDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  return Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1;
}

function renderTrip() {
  if (!state.activeTrip) return;
  const tripDays = getTripDays(state.activeTrip.startDate, state.activeTrip.endDate);
  const rainyDays = (state.activeTrip.weather || []).filter((day) => day.label === "Rain").length;
  elements.tripPageTitle.textContent = `${state.activeTrip.destination} trip plan`;
  elements.tripDestination.textContent = `${state.activeTrip.destination}, ${state.activeTrip.country}`;
  elements.tripLength.textContent = `${tripDays} day${tripDays === 1 ? "" : "s"}`;
  elements.weatherSummary.textContent =
    rainyDays > 1 ? `${rainyDays} rainy days expected` : `${state.activeTrip.weather?.[0]?.label || "Mild"} conditions`;
  elements.budgetTotal.textContent = formatCurrency(state.activeTrip.budgetBreakdown?.total || 0, state.activeTrip.currency);
  renderRecommendations(state.activeTrip.recommendations || []);
  renderWeather(state.activeTrip.weather || []);
  renderItinerary();
  renderBudget();
  renderMap();
}

function renderRecommendations(recommendations) {
  clearElement(elements.recommendationsList);
  elements.recommendationsList.className = "card-list";
  if (!recommendations.length) {
    elements.recommendationsList.className = "card-list empty-state";
    elements.recommendationsList.textContent = "No recommendations are available for this destination yet.";
    return;
  }

  const fragment = document.createDocumentFragment();
  recommendations.forEach((spot, index) => {
    const card = createElement("article", { className: "recommendation-card" });
    card.append(
      createElement("div", { className: "recommendation-meta", text: `Rank #${index + 1} • Score ${spot.score}` }),
      createElement("h3", { text: spot.name }),
      createElement("p", { text: describeSpot(spot) }),
    );
    const tagRow = createElement("div", { className: "tag-row" });
    tagRow.append(
      createElement("span", { className: "tag", text: labelizeType(spot.type) }),
      createElement("span", { className: "tag", text: spot.indoor ? "Indoor-friendly" : "Outdoor" }),
      createElement("span", { className: "tag", text: `${spot.duration}h visit` }),
      createElement("span", { className: "tag", text: formatCurrency(spot.cost, state.activeTrip.currency) }),
    );
    const actions = createElement("div", { className: "card-actions" });
    actions.append(buildActionButton("Add to itinerary", "small-btn", "add-recommendation", spot.name));
    card.append(tagRow, actions);
    fragment.append(card);
  });
  elements.recommendationsList.append(fragment);
}

function renderWeather(weather) {
  clearElement(elements.weatherList);
  elements.weatherList.className = "weather-grid";
  if (!weather.length) {
    elements.weatherList.className = "weather-grid empty-state";
    elements.weatherList.textContent = "Weather cards will appear here.";
    return;
  }

  const fragment = document.createDocumentFragment();
  weather.forEach((day) => {
    const card = createElement("article", { className: "weather-card" });
    card.append(
      createElement("div", { className: "weather-subtext", text: day.date }),
      createElement("strong", { text: `${day.icon} ${day.temperature}°C` }),
      createElement("div", { text: day.label }),
      createElement("p", { className: "weather-subtext", text: day.advice }),
    );
    fragment.append(card);
  });
  elements.weatherList.append(fragment);
}

function renderItinerary() {
  clearElement(elements.itineraryList);
  elements.itineraryList.className = "itinerary-list";
  const itinerary = state.activeTrip?.itinerary || [];

  if (!itinerary.length) {
    elements.itineraryList.className = "itinerary-list empty-state";
    elements.itineraryList.textContent = "Your generated itinerary will appear here.";
    return;
  }

  const fragment = document.createDocumentFragment();
  itinerary.forEach((day, dayIndex) => {
    const article = createElement("article", { className: "itinerary-day" });
    article.append(createElement("h3", { text: `Day ${day.dayNumber}` }));
    const itemsContainer = createElement("div", { className: "itinerary-items" });

    if (day.items.length) {
      day.items.forEach((item, itemIndex) => {
        const itemCard = createElement("div", { className: "itinerary-item" });
        const meta = createElement("div");
        meta.append(
          createElement("strong", { text: item.name }),
          createElement("div", {
            className: "item-meta",
            text: `${item.startTime} - ${item.endTime} • ${labelizeType(item.type)} • ${formatCurrency(item.cost, state.activeTrip.currency)}`,
          }),
        );
        const actions = createElement("div", { className: "itinerary-item-actions" });
        const up = buildActionButton("Up", "small-btn", "move-up", `${dayIndex}:${itemIndex}`);
        const down = buildActionButton("Down", "small-btn", "move-down", `${dayIndex}:${itemIndex}`);
        const remove = buildActionButton("Remove", "small-btn", "remove-item", item.id);
        remove.dataset.dayIndex = String(dayIndex);
        actions.append(up, down, remove);
        itemCard.append(meta, actions);
        itemsContainer.append(itemCard);
      });
    } else {
      itemsContainer.append(createElement("div", { className: "empty-state", text: "No activities assigned for this day yet." }));
    }

    article.append(itemsContainer, buildManualPlanForm(dayIndex));
    fragment.append(article);
  });
  elements.itineraryList.append(fragment);
}

function buildManualPlanForm(dayIndex) {
  const form = createElement("form", {
    className: "manual-plan-form",
    attributes: { "data-day-index": String(dayIndex), novalidate: "" },
  });
  form.append(
    buildLabeledField("Activity name", createElement("input", { attributes: { name: "name", type: "text", placeholder: "My custom plan", required: "" } })),
    buildLabeledField("Start", createElement("input", { attributes: { name: "startTime", type: "time", required: "" } })),
    buildLabeledField("End", createElement("input", { attributes: { name: "endTime", type: "time", required: "" } })),
    buildLabeledField("Type", buildTypeSelect()),
    buildLabeledField("Cost", createElement("input", { attributes: { name: "cost", type: "number", min: "0", step: "1", value: "0" } })),
  );
  form.append(createElement("button", { className: "small-btn", text: "Add Manually", attributes: { type: "submit" } }));
  return form;
}

function renderBudget() {
  state.activeTrip.budgetBreakdown = calculateBudget({
    itinerary: state.activeTrip.itinerary,
    tripDays: getTripDays(state.activeTrip.startDate, state.activeTrip.endDate),
    currency: state.activeTrip.currency,
    budget: state.activeTrip.budget,
  });
  const breakdown = state.activeTrip.budgetBreakdown;
  elements.budgetTotal.textContent = formatCurrency(breakdown.total, breakdown.currency);
  clearElement(elements.budgetBreakdown);
  elements.budgetBreakdown.className = "budget-breakdown";
  breakdown.rows.forEach((row) => {
    elements.budgetBreakdown.append(buildBudgetRow(row.label, formatCurrency(row.value, breakdown.currency)));
  });
  elements.budgetBreakdown.append(
    buildBudgetRow("Total estimate", formatCurrency(breakdown.total, breakdown.currency), "total"),
    buildBudgetRow(breakdown.remaining >= 0 ? "Budget remaining" : "Over budget", formatCurrency(Math.abs(breakdown.remaining), breakdown.currency)),
  );
}

function renderMap() {
  if (!state.activeTrip || !state.map) return;
  clearMapLayers();
  const items = state.activeTrip.itinerary.flatMap((day) => day.items);
  state.map.setView(state.activeTrip.center, 12);
  const centerMarker = L.marker(state.activeTrip.center).addTo(state.map);
  centerMarker.bindPopup(`<strong>${escapeHtml(state.activeTrip.destination)}</strong><br>${escapeHtml(state.activeTrip.country)}`);
  state.mapMarkers.push(centerMarker);

  items.forEach((item, index) => {
    const marker = L.marker(item.coords).addTo(state.map);
    marker.bindPopup(`<strong>${index + 1}. ${escapeHtml(item.name)}</strong><br>${escapeHtml(labelizeType(item.type))}`);
    state.mapMarkers.push(marker);
  });

  if (items.length > 1) {
    const latLngs = items.map((item) => item.coords);
    state.routeLine = L.polyline(latLngs, { color: "#1aa79d", weight: 4, opacity: 0.8 }).addTo(state.map);
    state.map.fitBounds(state.routeLine.getBounds(), { padding: [30, 30] });
  } else if (items.length === 1) {
    state.map.setView(items[0].coords, 13);
  }

  const { totalDistance, totalMinutes } = getRouteStats(items);
  elements.routeSummary.textContent =
    items.length > 1
      ? `Estimated route: ${totalDistance.toFixed(1)} km total • about ${Math.round(totalMinutes)} minutes between planned stops.`
      : "Add at least two itinerary items to estimate route travel time.";

  setTimeout(() => state.map.invalidateSize(), 60);
}

function addRecommendationToItinerary(name) {
  const spot = state.activeTrip?.recommendations.find((item) => item.name === name);
  if (!spot) return;
  state.pendingRecommendationName = name;
  openDayPicker(spot.name);
}

async function saveCurrentTrip(silent = false) {
  if (!state.activeTrip) {
    if (!silent) setFeedback(elements.tripStatus, "Generate a trip before saving.", "error");
    return null;
  }

  try {
    state.activeTrip.savedAt = new Date().toISOString();
    const payload = await apiFetch("/api/trips", {
      method: "POST",
      body: JSON.stringify({ trip: state.activeTrip }),
    });
    state.activeTrip = sanitizeTrip(payload.trip);
    await refreshTrips();
    renderHome();
    if (!silent) setFeedback(elements.tripStatus, "Trip saved securely to your account.", "success");
    return state.activeTrip;
  } catch (error) {
    if (!silent) setFeedback(elements.tripStatus, error.message, "error");
    return null;
  }
}

async function loadSavedTrip(tripId) {
  try {
    const payload = await apiFetch(`/api/trips/${tripId}`);
    state.activeTrip = sanitizeTrip(payload.trip);
    renderTrip();
    showScreen("trip");
    setFeedback(elements.tripStatus, "Saved trip loaded from the server.", "success");
  } catch (error) {
    setFeedback(elements.tripStatus, error.message, "error");
  }
}

async function deleteSavedTrip(tripId) {
  try {
    await apiFetch(`/api/trips/${tripId}`, { method: "DELETE" });
    await refreshTrips();
    renderHome();
  } catch (error) {
    setFeedback(elements.tripStatus, error.message, "error");
  }
}

async function exportTrip() {
  const trip = await saveCurrentTrip(true);
  if (!trip?.id) {
    setFeedback(elements.tripStatus, "Save the trip before exporting.", "error");
    return;
  }
  const exportUrl = `/api/trips/${trip.id}/export`;
  const downloadLink = document.createElement("a");
  downloadLink.href = exportUrl;
  downloadLink.download = "";
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  setFeedback(elements.tripStatus, "Your PDF download should begin now.", "success");
}

function handleSavedTripClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  if (button.dataset.action === "open-trip") loadSavedTrip(button.dataset.value);
  if (button.dataset.action === "delete-trip") deleteSavedTrip(button.dataset.value);
}

function handleRecommendationClick(event) {
  const button = event.target.closest("button[data-action='add-recommendation']");
  if (!button) return;
  addRecommendationToItinerary(button.dataset.value);
}

function handleDayPickerSubmit(event) {
  event.preventDefault();
  if (!state.activeTrip || !state.pendingRecommendationName) {
    closeDayPicker();
    return;
  }

  const dayIndex = Number(elements.dayPickerSelect.value);
  const spot = state.activeTrip.recommendations.find((item) => item.name === state.pendingRecommendationName);
  if (!spot || Number.isNaN(dayIndex) || !state.activeTrip.itinerary[dayIndex]) {
    closeDayPicker();
    return;
  }

  const targetDay = state.activeTrip.itinerary[dayIndex];
  const lastItem = targetDay.items[targetDay.items.length - 1];
  const startMinutes = lastItem ? parseTime(lastItem.endTime) + 45 : 9 * 60;
  const durationMinutes = Math.max(60, Math.round(spot.duration * 60));
  targetDay.items.push({
    ...spot,
    id: `${spot.name}-${crypto.randomUUID()}`,
    startTime: formatTime(startMinutes),
    endTime: formatTime(startMinutes + durationMinutes),
  });
  closeDayPicker();
  renderItinerary();
  renderBudget();
  renderMap();
  setFeedback(elements.tripStatus, `${spot.name} was added to Day ${dayIndex + 1}.`, "success");
}

function handleItineraryClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, value } = button.dataset;
  if (action === "move-up" || action === "move-down") {
    const [dayIndex, itemIndex] = value.split(":").map(Number);
    moveItineraryItem(dayIndex, itemIndex, action === "move-up" ? -1 : 1);
    return;
  }
  if (action === "remove-item") {
    removeItineraryItem(Number(button.dataset.dayIndex), value);
  }
}

function handleManualPlanSubmit(event) {
  const form = event.target.closest(".manual-plan-form");
  if (!form || !state.activeTrip) return;
  event.preventDefault();
  const dayIndex = Number(form.dataset.dayIndex);
  const formData = new FormData(form);
  const name = String(formData.get("name") || "").trim();
  const startTime = String(formData.get("startTime") || "");
  const endTime = String(formData.get("endTime") || "");
  const type = String(formData.get("type") || "culture");
  const cost = Number(formData.get("cost") || 0);
  clearInlineFormError(form);

  if (!name || !startTime || !endTime) {
    showInlineFormError(form, "Please fill in the activity name and times.");
    return;
  }
  if (parseTime(endTime) <= parseTime(startTime)) {
    showInlineFormError(form, "End time must be later than the start time.");
    return;
  }

  state.activeTrip.itinerary[dayIndex].items.push({
    id: `${name}-${crypto.randomUUID()}`,
    name,
    type,
    cost,
    duration: Math.max(1, (parseTime(endTime) - parseTime(startTime)) / 60),
    startTime,
    endTime,
    indoor: type !== "nature",
    popularity: 5,
    score: 0,
    coords: getManualItemCoords(dayIndex),
    manual: true,
  });
  form.reset();
  renderItinerary();
  renderBudget();
  renderMap();
  setFeedback(elements.tripStatus, `${name} was added to Day ${dayIndex + 1}.`, "success");
}

function moveItineraryItem(dayIndex, itemIndex, direction) {
  const items = state.activeTrip.itinerary[dayIndex].items;
  const newIndex = itemIndex + direction;
  if (newIndex < 0 || newIndex >= items.length) return;
  [items[itemIndex], items[newIndex]] = [items[newIndex], items[itemIndex]];
  renderItinerary();
  renderMap();
}

function removeItineraryItem(dayIndex, itemId) {
  state.activeTrip.itinerary[dayIndex].items = state.activeTrip.itinerary[dayIndex].items.filter((item) => item.id !== itemId);
  renderItinerary();
  renderBudget();
  renderMap();
  setFeedback(elements.tripStatus, "Activity removed from the itinerary.", "success");
}

function openDayPicker(spotName) {
  clearElement(elements.dayPickerSelect);
  state.activeTrip.itinerary.forEach((day, index) => {
    elements.dayPickerSelect.append(createElement("option", { text: `Day ${day.dayNumber}`, attributes: { value: String(index) } }));
  });
  elements.dayPickerPrompt.textContent = `Choose which day should include ${spotName}.`;
  if (typeof elements.dayPickerDialog.showModal === "function") {
    elements.dayPickerDialog.showModal();
  } else {
    elements.dayPickerDialog.setAttribute("open", "");
  }
}

function closeDayPicker() {
  state.pendingRecommendationName = null;
  if (typeof elements.dayPickerDialog.close === "function") {
    elements.dayPickerDialog.close();
  } else {
    elements.dayPickerDialog.removeAttribute("open");
  }
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isAdmin: Boolean(user.isAdmin),
  };
}

function sanitizeTrip(trip) {
  const cleanTrip = structuredClone(trip);
  cleanTrip.itinerary = Array.isArray(cleanTrip.itinerary) ? cleanTrip.itinerary : [];
  cleanTrip.recommendations = Array.isArray(cleanTrip.recommendations) ? cleanTrip.recommendations : [];
  cleanTrip.weather = Array.isArray(cleanTrip.weather) ? cleanTrip.weather : [];
  cleanTrip.budgetBreakdown = cleanTrip.budgetBreakdown || {
    currency: cleanTrip.currency || "GBP",
    rows: [],
    total: 0,
    remaining: 0,
  };
  return cleanTrip;
}

function calculateBudget({ itinerary, tripDays, currency, budget }) {
  const activityCost = itinerary.flatMap((day) => day.items).reduce((sum, item) => sum + Number(item.cost || 0), 0);
  const foodCost = tripDays * 32;
  const transportCost = Math.max(18, tripDays * 12);
  const totalBase = foodCost + transportCost + activityCost;
  const rate = currencyRates[currency] || 1;
  const total = totalBase * rate;
  return {
    currency,
    budget,
    rows: [
      { label: "Food", value: foodCost * rate },
      { label: "Transport", value: transportCost * rate },
      { label: "Activities", value: activityCost * rate },
    ],
    total,
    remaining: budget - total,
  };
}

function setGenerateButtonLoading(isLoading) {
  elements.generateBtn.disabled = isLoading;
  elements.generateBtn.textContent = isLoading ? "Loading..." : "Generate Plan";
}

function clearMapLayers() {
  state.mapMarkers.forEach((marker) => marker.remove());
  state.mapMarkers = [];
  if (state.routeLine) {
    state.routeLine.remove();
    state.routeLine = null;
  }
}

function getRouteStats(items) {
  let totalDistance = 0;
  for (let index = 1; index < items.length; index += 1) {
    totalDistance += haversine(items[index - 1].coords, items[index].coords);
  }
  return {
    totalDistance,
    totalMinutes: (totalDistance / 24) * 60,
  };
}

function haversine([lat1, lon1], [lat2, lon2]) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadius = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getManualItemCoords(dayIndex) {
  const base = state.activeTrip?.center || [48.8566, 2.3522];
  const offset = 0.01 + dayIndex * 0.005 + state.activeTrip.itinerary[dayIndex].items.length * 0.002;
  return [base[0] + offset, base[1] - offset];
}

function formatCurrency(amount, currency) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(amount);
}

function formatDateLabel(value) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function labelizeType(type) {
  return String(type || "").replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function describeSpot(spot) {
  if (spot.type === "food") return "A food-focused stop picked for strong local flavor and traveler appeal.";
  if (spot.type === "culture") return "A cultural highlight that adds depth and structure to the plan.";
  if (spot.type === "nature") return "A scenic option that works especially well on better weather days.";
  if (spot.type === "nightlife") return "An evening pick that brings local energy into the itinerary.";
  return "A hidden gem selected to make the trip feel more personal.";
}

function syncRangeValues() {
  elements.foodRangeValue.textContent = elements.foodRange.value;
  elements.cultureRangeValue.textContent = elements.cultureRange.value;
  elements.natureRangeValue.textContent = elements.natureRange.value;
  elements.nightlifeRangeValue.textContent = elements.nightlifeRange.value;
}

function setFeedback(element, message, type = "info") {
  element.textContent = message;
  element.className = "form-feedback";
  if (message) element.classList.add(`is-${type}`);
}

function setInputError(input) {
  input.classList.add("input-error");
}

function clearInputError(input) {
  input.classList.remove("input-error");
}

function showInlineFormError(form, message) {
  let error = form.querySelector(".inline-error");
  if (!error) {
    error = createElement("p", { className: "inline-error" });
    form.append(error);
  }
  error.textContent = message;
}

function clearInlineFormError(form) {
  const error = form.querySelector(".inline-error");
  if (error) error.remove();
}

function buildActionButton(text, className, action, value) {
  return createElement("button", {
    className,
    text,
    attributes: {
      type: "button",
      "data-action": action,
      "data-value": value,
    },
  });
}

function buildBudgetRow(label, value, extraClass = "") {
  const row = createElement("div", { className: `budget-row ${extraClass}`.trim() });
  row.append(createElement("span", { text: label }), createElement("strong", { text: value }));
  return row;
}

function buildLabeledField(labelText, field) {
  const label = createElement("label");
  label.append(createElement("span", { text: labelText }), field);
  return label;
}

function buildTypeSelect() {
  const select = createElement("select", { attributes: { name: "type" } });
  [
    ["culture", "Culture"],
    ["food", "Food"],
    ["nature", "Nature"],
    ["nightlife", "Nightlife"],
    ["hidden_gem", "Hidden Gem"],
  ].forEach(([value, label]) => {
    select.append(createElement("option", { text: label, attributes: { value } }));
  });
  return select;
}

function parseTime(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  const normalized = Math.max(minutes, 0);
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function clearElement(element) {
  element.textContent = "";
}

function createElement(tagName, options = {}) {
  const element = document.createElement(tagName);
  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = options.text;
  if (options.attributes) {
    Object.entries(options.attributes).forEach(([name, value]) => {
      element.setAttribute(name, value);
    });
  }
  return element;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    credentials: "same-origin",
    ...options,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }
  return payload;
}

init();
