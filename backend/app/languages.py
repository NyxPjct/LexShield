from typing import Literal

DocumentLanguage = Literal["auto", "pt", "en", "es", "fr", "de", "it", "other"]

OCR_MODELS: dict[str, str] = {
    "pt": "por",
    "en": "eng",
    "es": "spa",
    "fr": "fra",
    "de": "deu",
    "it": "ita",
}
DEFAULT_OCR_MODELS = "+".join(OCR_MODELS.values())
