# Reference-image provider

Workers AI FLUX.2 klein 4B uses the existing Cloudflare binding and accepts a binary reference image. Set `FASHION_ENABLED=1` on the Worker only after verifying the account's plan, quota and commercial terms. The deployed default is disabled. An uploaded reference is sent only when the owner starts a job. The current bounds are four attempts per UTC day, 30 per month, 40 per design and one in flight. Images still require review.

Cloudflare lists a 10,000-neuron daily free allocation on Workers Free, shared with the customer advisor. At the listed rate, one input tile and two output tiles are about 57.5 neurons, equivalent to about $0.00063 at paid marginal pricing. Actual billing depends on input and output tiling and account terms. Basic file storage, cropping, manually uploaded inspiration and review are independent of inference.

- [Cloudflare reference-image binding example](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/)
- [Cloudflare AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [Cloudflare R2 prices](https://developers.cloudflare.com/r2/pricing/)
- [OpenAI image-editing documentation](https://developers.openai.com/api/docs/guides/image-generation)
- [Gemini image pricing](https://ai.google.dev/gemini-api/docs/pricing/)
- [European textile composition requirements, Article 16](https://eur-lex.europa.eu/eli/reg/2011/1007/oj/eng)
