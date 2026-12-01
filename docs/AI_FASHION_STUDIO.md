# AI Fashion Studio

The studio keeps a reference image for each colourway and stores generated or manually uploaded inspiration privately. Its styles cover folded fabric, detail and drape, a French-inspired adult fashion model, another garment and a combined fabric-and-model shot. Only owner-approved images from the current reference can appear in a published revision. Keep the genuine photograph as the cover and show the inspiration disclosure on garment views.

The five-colour floral file is one design. Crops are unretouched sections of the owner's photograph. The visual descriptions for the five colours are provisional. Composition, price, width, care, origin, stock and supplier references require confirmation from the owner.

Cloudflare D1 currently stores metadata and bounded image chunks through the existing binding. Reassess private R2 before scaling catalogue media. Long-running generation is tracked in D1 and starts in the Worker background after the job is claimed. There is no automatic paid retry.
