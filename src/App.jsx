import { useState, useEffect } from "react";
import "./App.css";

const GROQ_KEY = import.meta.env.VITE_GROQ_KEY;

const DIET_OPTIONS = [
  { id: "vegetarian", label: "🥦 Vegetarian", desc: "No meat or fish" },
  { id: "eggetarian", label: "🥚 Eggetarian", desc: "Veg + eggs" },
  { id: "non-vegetarian", label: "🍗 Non-Veg", desc: "Everything" },
];

const CUISINE_OPTIONS = [
  "Any", "North Indian", "South Indian", "Bengali",
  "Gujarati", "Mediterranean", "Chinese", "Italian", "Continental",
];

const NUTRITION_OPTIONS = [
  "Balanced", "High protein", "High fibre", "Low carb",
  "Low calorie", "High iron", "Low fat",
];

const ALLERGY_OPTIONS = [
  "None", "Nuts", "Gluten", "Dairy", "Eggs", "Shellfish", "Soy",
];

const PREFS_KEY = "sg_preferences";
const FAVS_KEY = "sg_favourites";

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function savePrefs(prefs) {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

function loadFavs() {
  try {
    const raw = localStorage.getItem(FAVS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveFavs(favs) {
  localStorage.setItem(FAVS_KEY, JSON.stringify(favs));
}

async function fetchRecipes(intent, prefs) {
  const { diet, cuisines, nutrition, allergies, servings } = prefs;

  const cuisineText = cuisines.includes("Any") || cuisines.length === 0
    ? "any cuisine"
    : cuisines.join(", ");

  const nutritionText = nutrition.length > 0
    ? nutrition.join(", ")
    : "balanced";

  const allergyText = allergies.includes("None") || allergies.length === 0
    ? "none"
    : allergies.join(", ");

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_KEY}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content: `You are a helpful nutritionist and meal planner.
The user is ${diet}. Only suggest recipes that strictly match this diet.
Cuisine preference: ${cuisineText}. Prioritise recipes from these cuisines.
Nutrition goals: ${nutritionText}. Recipes must meet these nutritional goals.
STRICT allergy requirement: recipes must contain absolutely NO ${allergyText}. This is a hard constraint.
The recipe should serve ${servings} people. Scale all ingredient quantities accordingly.
Return ONLY a JSON array of 3 recipe suggestions. No extra text, no markdown, no backticks.
Format: [{"name":"...","description":"...","time":"...","calories":"...","macros":{"protein":0,"carbs":0,"fibre":0,"fat":0},"ingredients":[{"name":"...","qty":1,"unit":"..."}]}]
qty must always be a number. macros are per serving in grams except calories.
CRITICAL: Return valid JSON only. No trailing commas. No comments. No extra text. No markdown.`,
        },
        { role: "user", content: intent },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errBody = await response.json();
    throw new Error(`API returned ${response.status}: ${errBody.error?.message || "unknown error"}`);
  }

  const data = await response.json();
  const text = data.choices[0].message.content.trim();
  let clean = text.replace(/```json|```/g, "").trim();

  const start = clean.indexOf("[");
  const end = clean.lastIndexOf("]");
  if (start !== -1 && end !== -1) {
    clean = clean.slice(start, end + 1);
  }

  try {
    return JSON.parse(clean);
  } catch (e) {
    console.warn("JSON parse failed, retrying:", e.message);

    const retryResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_KEY}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          {
            role: "system",
            content: `Return ONLY a valid JSON array. No text before or after. No markdown.
Format exactly: [{"name":"Recipe Name","description":"One sentence","time":"20 mins","calories":"350 kcal","macros":{"protein":20,"carbs":30,"fibre":5,"fat":10},"ingredients":[{"name":"ingredient","qty":1,"unit":"cup"}]}]`,
          },
          {
            role: "user",
            content: `Give me 3 ${diet} recipes for: ${intent}. Cuisine: ${cuisineText}. Goals: ${nutritionText}. No ${allergyText}. For ${servings} people.`,
          },
        ],
        temperature: 0.3,
      }),
    });

    const retryData = await retryResponse.json();
    const retryText = retryData.choices[0].message.content.trim();
    const retryClean = retryText.replace(/```json|```/g, "").trim();
    const retryStart = retryClean.indexOf("[");
    const retryEnd = retryClean.lastIndexOf("]");
    return JSON.parse(retryClean.slice(retryStart, retryEnd + 1));
  }
}

function mergeIngredients(cart, newIngredients) {
  const updated = cart.map(item => ({ ...item }));
  newIngredients.forEach((item) => {
    const existing = updated.find(
      (c) => c.name.toLowerCase() === item.name.toLowerCase() && c.unit === item.unit
    );
    if (existing) {
      existing.qty = parseFloat(existing.qty) + parseFloat(item.qty);
    } else {
      updated.push({ ...item, qty: parseFloat(item.qty) });
    }
  });
  return updated;
}

function PreferencesCard({ prefs, onChange }) {
  const { cuisines, nutrition, allergies, servings, remember } = prefs;

  function toggleMulti(field, value, exclusiveValue) {
    const current = prefs[field];
    let next;
    if (value === exclusiveValue) {
      next = [exclusiveValue];
    } else {
      const without = current.filter(v => v !== exclusiveValue);
      next = without.includes(value)
        ? without.filter(v => v !== value)
        : [...without, value];
      if (next.length === 0) next = [exclusiveValue];
    }
    onChange({ ...prefs, [field]: next });
  }

  return (
    <div className="prefs-card">
      <div className="prefs-row">
        <p className="section-label">Cuisine</p>
        <div className="pill-group">
          {CUISINE_OPTIONS.map(c => (
            <button
              key={c}
              className={`pill-btn ${cuisines.includes(c) ? "selected" : ""}`}
              onClick={() => toggleMulti("cuisines", c, "Any")}
            >{c}</button>
          ))}
        </div>
      </div>

      <div className="prefs-row">
        <p className="section-label">Nutrition goals</p>
        <div className="pill-group">
          {NUTRITION_OPTIONS.map(n => (
            <button
              key={n}
              className={`pill-btn ${nutrition.includes(n) ? "selected" : ""}`}
              onClick={() => toggleMulti("nutrition", n, "Balanced")}
            >{n}</button>
          ))}
        </div>
      </div>

      <div className="prefs-row">
        <p className="section-label">Allergies</p>
        <div className="pill-group">
          {ALLERGY_OPTIONS.map(a => (
            <button
              key={a}
              className={`pill-btn allergy ${allergies.includes(a) ? "selected" : ""}`}
              onClick={() => toggleMulti("allergies", a, "None")}
            >{a}</button>
          ))}
        </div>
      </div>

      <div className="prefs-row prefs-bottom">
        <div className="servings-row">
          <p className="section-label" style={{ margin: 0 }}>Serving size</p>
          <div className="servings-control">
            <button
              className="serv-btn"
              onClick={() => onChange({ ...prefs, servings: Math.max(1, servings - 1) })}
            >−</button>
            <span className="serv-value">{servings}</span>
            <button
              className="serv-btn"
              onClick={() => onChange({ ...prefs, servings: Math.min(10, servings + 1) })}
            >+</button>
            <span className="serv-label">people</span>
          </div>
        </div>

        <label className="remember-toggle">
          <input
            type="checkbox"
            checked={remember}
            onChange={e => onChange({ ...prefs, remember: e.target.checked })}
          />
          <span className="toggle-track">
            <span className="toggle-thumb" />
          </span>
          <span className="remember-label">Remember my preferences</span>
        </label>
      </div>
    </div>
  );
}

function MacroBar({ macros, servings }) {
  if (!macros) return null;
  const p = Math.round(macros.protein * servings);
  const c = Math.round(macros.carbs * servings);
  const f = Math.round(macros.fibre * servings);
  const fa = Math.round(macros.fat * servings);
  return (
    <div className="macro-bar">
      <div className="macro-item protein">
        <span className="macro-val">{p}g</span>
        <span className="macro-lbl">protein</span>
      </div>
      <div className="macro-item carbs">
        <span className="macro-val">{c}g</span>
        <span className="macro-lbl">carbs</span>
      </div>
      <div className="macro-item fibre">
        <span className="macro-val">{f}g</span>
        <span className="macro-lbl">fibre</span>
      </div>
      <div className="macro-item fat">
        <span className="macro-val">{fa}g</span>
        <span className="macro-lbl">fat</span>
      </div>
    </div>
  );
}

function RecipeCard({ recipe, onAddToCart, added, index, servings, isFav, onToggleFav }) {
  const colors = [
    { bg: "#FFF5F0", accent: "#FF6B35", light: "#FFE8DC" },
    { bg: "#F0FFF4", accent: "#38A169", light: "#C6F6D5" },
    { bg: "#EFF6FF", accent: "#3B82F6", light: "#DBEAFE" },
  ];
  const color = colors[index % colors.length];

  return (
    <div
      className={`recipe-card ${added ? "added" : ""}`}
      style={{
        "--card-bg": color.bg,
        "--card-accent": color.accent,
        "--card-light": color.light,
        animationDelay: `${index * 0.12}s`,
      }}
    >
      <div className="card-accent-bar" />
      <div className="recipe-header">
        <div className="recipe-title-group">
          <div className="recipe-title-row">
            <h2>{recipe.name}</h2>
            <button
              className={`fav-btn ${isFav ? "faved" : ""}`}
              onClick={() => onToggleFav(recipe)}
              title={isFav ? "Remove from favourites" : "Save to favourites"}
            >{isFav ? "♥" : "♡"}</button>
          </div>
          <p className="recipe-desc">{recipe.description}</p>
        </div>
        <div className="recipe-meta">
          <span className="recipe-badge time-badge">⏱ {recipe.time}</span>
          <span className="recipe-badge serv-badge">👥 {servings} people</span>
          {recipe.calories && (
            <span className="recipe-badge cal-badge">🔥 {recipe.calories}</span>
          )}
        </div>
      </div>

      <MacroBar macros={recipe.macros} servings={servings} />

      <div className="ingredients">
        <p className="ingredients-title">Ingredients</p>
        <ul>
          {recipe.ingredients.map((ing, i) => (
            <li key={i}>
              <span className="ing-dot" />
              <span className="ing-name">{ing.name}</span>
              <span className="ing-qty">{ing.qty} {ing.unit}</span>
            </li>
          ))}
        </ul>
      </div>

      <button
        className={`add-btn ${added ? "added" : ""}`}
        onClick={() => onAddToCart(recipe)}
        disabled={added}
      >
        {added ? "✓ Added to Cart" : "Add ingredients to cart"}
      </button>
    </div>
  );
}

function CartItem({ item, onRemove }) {
  return (
    <li className="cart-item">
      <div className="cart-item-info">
        <span className="cart-dot" />
        <span className="cart-item-name">{item.name}</span>
      </div>
      <button className="remove-btn" onClick={() => onRemove(item.name, item.unit)}>✕</button>
    </li>
  );
}

function Cart({ items, onRemove, onClear, onSendToExtension, sentToExtension }) {
  const STORES = [
    {
      id: "blinkit",
      name: "Blinkit",
      color: "#F9C842",
      textColor: "#1a1a2e",
      emoji: "⚡",
      url: (item) => `https://blinkit.com/search?q=${encodeURIComponent(item)}`,
    },
    {
      id: "bigbasket",
      name: "BigBasket",
      color: "#84C225",
      textColor: "#fff",
      emoji: "🧺",
      url: (item) => `https://www.bigbasket.com/ps/?q=${encodeURIComponent(item)}&sort=price_asc`,
    },
  ];

  function openAllOnStore(store) {
    items.forEach((item, i) => {
      setTimeout(() => window.open(store.url(item.name), "_blank"), i * 400);
    });
  }

  if (items.length === 0) {
    return (
      <div className="cart cart-empty">
        <div className="cart-empty-icon">🛒</div>
        <p>Your cart is empty</p>
        <span>Add a recipe to get started</span>
      </div>
    );
  }

  return (
    <div className="cart">
      <div className="cart-header">
        <div>
          <h2>🛒 Your Cart</h2>
          <span className="cart-count">{items.length} item{items.length !== 1 ? "s" : ""}</span>
        </div>
        <button className="clear-btn" onClick={onClear}>Clear all</button>
      </div>

      <ul className="cart-list">
        {items.map((item, i) => (
          <CartItem
            key={`${item.name}-${item.unit}-${i}`}
            item={item}
            onRemove={onRemove}
  />
))}
      </ul>

      <div className="cart-footer">
        <button
          className="send-ext-btn"
          onClick={onSendToExtension}
        >
          {sentToExtension ? "✓ Sent! Check extension popup" : "🔌 Send to Extension → Auto Add"}
        </button>
        <p className="store-note">🛵 Or search manually on a store:</p>
        <div className="store-btns">
          {STORES.map((store) => (
            <button
              key={store.id}
              className="store-btn"
              style={{ background: store.color, color: store.textColor }}
              onClick={() => openAllOnStore(store)}
            >
              {store.emoji} Shop on {store.name}
            </button>
          ))}
        </div>
        <p className="popup-note">Allow popups if your browser blocks them</p>
      </div>
    </div>
  );
}

function FavouritesDrawer({ favs, onClose, onAddToCart, onRemoveFav }) {
  return (
    <div className="drawer-overlay" onClick={onClose}>
      <div className="drawer" onClick={e => e.stopPropagation()}>
        <div className="drawer-header">
          <h2>♥ Saved Recipes</h2>
          <button className="drawer-close" onClick={onClose}>✕</button>
        </div>
        {favs.length === 0 ? (
          <div className="drawer-empty">
            <p>No saved recipes yet</p>
            <span>Tap ♡ on any recipe to save it here</span>
          </div>
        ) : (
          <div className="drawer-list">
            {favs.map((recipe, i) => (
              <div key={i} className="drawer-item">
                <div className="drawer-item-info">
                  <p className="drawer-item-name">{recipe.name}</p>
                  <p className="drawer-item-meta">{recipe.time} · {recipe.calories}</p>
                </div>
                <div className="drawer-item-actions">
                  <button
                    className="drawer-add-btn"
                    onClick={() => { onAddToCart(recipe); onClose(); }}
                  >Add to cart</button>
                  <button
                    className="drawer-remove-btn"
                    onClick={() => onRemoveFav(recipe.name)}
                  >✕</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const DEFAULT_PREFS = {
  diet: "",
  cuisines: ["Any"],
  nutrition: ["Balanced"],
  allergies: ["None"],
  servings: 2,
  remember: false,
};

export default function App() {
  const saved = loadPrefs();
  const [prefs, setPrefs] = useState(saved || DEFAULT_PREFS);
  const [intent, setIntent] = useState("");
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cart, setCart] = useState([]);
  const [addedRecipes, setAddedRecipes] = useState([]);
  const [favs, setFavs] = useState(loadFavs());
  const [showFavs, setShowFavs] = useState(false);
  const [sentToExtension, setSentToExtension] = useState(false);

  useEffect(() => {
    if (prefs.remember) savePrefs(prefs);
    else localStorage.removeItem(PREFS_KEY);
  }, [prefs]);

  async function handleSearch() {
    if (!intent.trim() || !prefs.diet) return;
    setLoading(true);
    setError("");
    setRecipes([]);
    setAddedRecipes([]);
    try {
      const results = await fetchRecipes(intent, prefs);
      setRecipes(results);
    } catch (e) {
      setError("Something went wrong: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  function handleAddToCart(recipe) {
    setCart(prev => mergeIngredients(prev, recipe.ingredients));
    setAddedRecipes(prev => [...prev, recipe.name]);
  }

  function handleRemove(name, unit) {
    setCart(prev => prev.filter(i => !(i.name === name && i.unit === unit)));
  }

  function handleQtyChange(name, unit, delta) {
    setCart(prev =>
      prev
        .map(item => {
          if (item.name === name && item.unit === unit) {
            const newQty = Math.max(0, parseFloat(item.qty) + delta);
            return { ...item, qty: parseFloat(newQty.toFixed(1)) };
          }
          return item;
        })
        .filter(item => item.qty > 0)
    );
  }

  function handleClear() {
    setCart([]);
    setAddedRecipes([]);
  }

  function handleToggleFav(recipe) {
    const isFav = favs.some(f => f.name === recipe.name);
    const next = isFav
      ? favs.filter(f => f.name !== recipe.name)
      : [...favs, { ...recipe, savedAt: Date.now() }];
    setFavs(next);
    saveFavs(next);
  }

  function handleRemoveFav(name) {
    const next = favs.filter(f => f.name !== name);
    setFavs(next);
    saveFavs(next);
  }

  function handleSendToExtension() {
    if (cart.length === 0) return;
    localStorage.setItem("sg_cart", JSON.stringify(cart));
    window.dispatchEvent(new Event("sg_cart_updated"));
    setSentToExtension(true);
    setTimeout(() => setSentToExtension(false), 3000);
  }

  return (
    <div className="app">
      {showFavs && (
        <FavouritesDrawer
          favs={favs}
          onClose={() => setShowFavs(false)}
          onAddToCart={handleAddToCart}
          onRemoveFav={handleRemoveFav}
        />
      )}

      <div className="hero">
        <div className="hero-bg" />
        <div className="hero-content">
          <div>
            <h1>🛒 Smart Grocery</h1>
            <p>Tell me what you want to eat — I'll plan it and build your cart.</p>
          </div>
          <button
            className="favs-btn"
            onClick={() => setShowFavs(true)}
          >
            ♥ Saved {favs.length > 0 && <span className="favs-count">{favs.length}</span>}
          </button>
        </div>
      </div>

      <div className="controls-card">
        <div className="diet-section">
          <p className="section-label">I am</p>
          <div className="diet-options">
            {DIET_OPTIONS.map(opt => (
              <button
                key={opt.id}
                className={`diet-btn ${prefs.diet === opt.id ? "selected" : ""}`}
                onClick={() => setPrefs(p => ({ ...p, diet: opt.id }))}
              >
                <span className="diet-emoji">{opt.label.split(" ")[0]}</span>
                <span className="diet-label">{opt.label.split(" ").slice(1).join(" ")}</span>
                <span className="diet-desc">{opt.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <PreferencesCard prefs={prefs} onChange={setPrefs} />

        <div className="search-section">
          <p className="section-label">I want to</p>
          <div className="search-row">
            <input
              type="text"
              placeholder='e.g. "eat healthy this week" or "cook something quick"'
              value={intent}
              onChange={e => setIntent(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleSearch()}
              disabled={!prefs.diet}
            />
            <button
              onClick={handleSearch}
              disabled={loading || !prefs.diet || !intent.trim()}
              className="search-btn"
            >
              {loading ? "Thinking..." : "Find Recipes →"}
            </button>
          </div>
          {!prefs.diet && <p className="hint">👆 Pick your diet preference first</p>}
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {loading && (
        <div className="loading">
          <div className="loading-dots"><span /><span /><span /></div>
          <p>Finding the best recipes for you...</p>
        </div>
      )}

      {recipes.length > 0 && (
        <div className="main-layout">
          <div className="recipes-col">
            {recipes.map((recipe, i) => (
              <RecipeCard
                key={i}
                recipe={recipe}
                index={i}
                servings={prefs.servings}
                onAddToCart={handleAddToCart}
                added={addedRecipes.includes(recipe.name)}
                isFav={favs.some(f => f.name === recipe.name)}
                onToggleFav={handleToggleFav}
              />
            ))}
          </div>
          <div className="cart-col">
            <Cart
            items={cart}
            onRemove={handleRemove}
            onClear={handleClear}
            onSendToExtension={handleSendToExtension}
            sentToExtension={sentToExtension}
          />
          </div>
        </div>
      )}
    </div>
  );
}