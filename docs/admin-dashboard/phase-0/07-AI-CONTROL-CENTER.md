# AI Control Center
Existing: Hugging Face helper only (`utils/ai.js`). Everything else is new.
Modules: providers, encrypted keys, model registry (id, capabilities, context, price with "checked on" date, availability, default, fallback), versioned prompts (draft, test, activate, restore), features.
Each feature (PDF assistant, summary, analysis, OCR help, translation, extraction, classification, writing, support, SEO, custom) has its own on/off, provider, model, prompt version, allowed roles, rate, token and monthly cost limit.
**Privacy:** the homepage promises files are not uploaded (Translate asks first). Any AI feature that sends content out needs the same consent prompt and a privacy policy update.
