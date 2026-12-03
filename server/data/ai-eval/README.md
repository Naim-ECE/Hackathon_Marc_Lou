Put a SMALL sample of disease images here for evaluating /api/ai/diagnose (gitignored).
Layout: server/data/ai-eval/<crop-slug>/<disease-key>/*.jpg
Example: server/data/ai-eval/rice/tungro/img1.jpg ; server/data/ai-eval/mango/anthracnose/img1.jpg
Folder names MUST match "cropSlug" and "key" in server/data/seed/disease-knowledge.json.
Use 5 to 10 images per class. Never commit images.
