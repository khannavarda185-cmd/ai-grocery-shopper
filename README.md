Smart Grocery

AI-powered meal planning that turns your food intent into a structured grocery cart — and automatically adds items to Blinkit.

The problem statement:

Online grocery shopping is optimised for people who already know exactly what they want to buy. But most people don't start with "500g onions". They start with the thought - "I want to eat healthy this week" or "I need quick meals for two".

The gap between a meal intent and grocery cart is filled with multiple decisions and actions: what to eat, what would suffice my nutritional needs, recipe hunting, manual searching item by item, and zero memory of your preferences.

Smart Grocery closes that gap.

---

Who it's for

- People who plan meals weekly but find grocery shopping tedious
- Health-conscious users who want recipes matched to their nutrition goals

Primary persona: urban Indian professional, 24–35, cooking at home 3–5 days a week, values time and health but doesn't want to think too hard about either.


How it works?

User sets preferences  -> AI generates recipes -> User builds cart 
Diet / cuisine  -> 3 recipes with macros -> Ingredients merged nutrition goals / ingredients scaled to across recipes, allergies / serving size, filtered quantities shown, serving size to all constraints favourites saved 
  Chrome extension sends cart to Blinkit. Once blinkit is open, for each ingredient:
	2	Types ingredient, scores suggestions by similarity
	3	On results page, scores each product name
	4	Clicks add (to cart) on the highest scoring match

---

Key technical decisions

Why Groq (Llama 3.3) instead of OpenAI or Anthropic?
Groq offers a generous free tier with no credit card required — important for building in India where international payment access is limited. Llama 3.3 70B produces structured JSON reliably enough for our use case with a strict system prompt.

Why localStorage for favourites instead of a database?
Zero infrastructure, zero auth, zero cost. For a portfolio MVP the tradeoff is correct — persistence across sessions works, and the data is personal so there's no sharing requirement. A database becomes the right call when user accounts or cross-device sync are needed.

Why a Chrome extension instead of a Blinkit API?
Blinkit, Instamart, Zepto and BigBasket don't expose public cart APIs. The extension runs JavaScript inside the actual Blinkit tab — the same approach used by tools like Honey and Rakuten. It's the only viable path for third-party cart automation on Indian quick commerce platforms without a partnership agreement.

Why two-level similarity scoring?
First attempt: click the first search suggestion. Result: searching "onion" clicked "Onion Pakoda" (sponsored, ranked first).  
Second attempt: click the best-scored suggestion, then click the first add button on results. Result: suggestion was correct ("Onion") but the first add button belonged to "Garden Onion Pakoda Namkeen" (sponsored product).  
Final approach: score both the suggestion AND every product on the results page. "Onion" now correctly adds fresh onion.

---

Prioritisation and Reasoning

1) Intent search + recipe cards | Core value — nothing works without this 
2) Diet preference | Immediate personalisation, single selector 
3) Groq API integration | Free tier works in India, no card needed 
4) Cart + Blinkit redirect | Closes the loop from recipe to purchase 
5) Chrome extension | Removes the last manual step — true automation 
6) Cuisine + nutrition + allergies | Deeper personalisation, all in one preferences card 
7) Serving size scaler | High impact, trivial to build once AI prompt is set 
8) Favourites | Retention feature — brings users back 
9) Macro bar | Builds trust with health-conscious users 
10) Similarity scoring fix | Quality — wrong items being added killed the UX 

Features intentionally not built yet: user accounts, real-time pricing, weekly planner. Each requires infrastructure that would slow down the MVP without adding proportional value at this stage.

---

Tech stack

Frontend: React + Vite - Fast setup, component model fits the UI 
AI:  Groq — Llama 3.3 70B - Free tier, works in India, reliable JSON output 
Styling: Custom CSS - Full control, no Tailwind compiler needed in browser 
Persistence: localStorage - Zero infrastructure for MVP 
Extension: Chrome Manifest V3 - Current standard, content scripts have page access 
Automation: Similarity scoring - No public API available, scoring beats blind first-click 

---

Possible Future scope

High priority
- Weekly meal planner — plan all 7 days, one consolidated Blinkit cart
- Pantry mode — mark items you already have, remove from cart automatically
- Budget cap — AI picks recipes under a ₹ limit

Medium priority
- Cook time filter — "I only have 20 minutes"
- Recipe history — reorder last week's plan in one tap
- BigBasket extension support

Longer term
- User accounts + cross-device sync
- Amazon Business Cart API integration (supports India, real programmatic add-to-cart)
- Nutritionist-validated meal plans
- WhatsApp bot interface — send your intent as a message, get a cart back
