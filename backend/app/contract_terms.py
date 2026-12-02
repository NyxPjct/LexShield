"""Contract vocabulary for the local triage. Findings use the original text as evidence."""

INTERNATIONAL_TERMS: dict[str, dict[str, str]] = {
    "en": {
        "penalty": r"penalt(?:y|ies)|termination fees?|late fees?|liquidated damages",
        "renewal": r"automatic(?:ally)? renew(?:al|s|ed)?|auto[- ]renew(?:al|s)?",
        "adjustment": r"price (?:adjustments?|increases?)|inflation index(?:ation)?",
        "cancellation": r"terminat(?:e|es|ed|ion)|cancell?ation|minimum commitment",
        "credit": r"interest rates?|late interest|annual percentage rate|finance charges?",
        "data": r"personal data|data (?:sharing|processing)",
        "forum": r"jurisdiction|arbitration|governing law",
    },
    "es": {
        "penalty": r"multa[s]?|penaliza(?:ción|ciones)|cláusula penal",
        "renewal": r"renovación automática|prórroga automática",
        "adjustment": r"reajuste[s]?|ajuste de precio[s]?|actualización de la renta",
        "cancellation": r"rescisión|cancelación|desistimiento|permanencia mínima",
        "credit": r"intereses|tasa de interés|cargos financieros",
        "data": r"datos personales|tratamiento de datos|cesión de datos",
        "forum": r"jurisdicción|arbitraje|ley aplicable",
    },
    "fr": {
        "penalty": r"pénalité[s]?|clause pénale|frais de résiliation",
        "renewal": r"renouvellement automatique|tacite reconduction",
        "adjustment": r"révision du (?:prix|loyer)|indexation",
        "cancellation": r"résiliation|rétractation|engagement minimum",
        "credit": r"taux d[’']intérêt|intérêts de retard|frais financiers",
        "data": r"données personnelles|données à caractère personnel",
        "forum": r"arbitrage|juridiction compétente|droit applicable",
    },
    "de": {
        "penalty": r"Vertragsstrafe[n]?|Verzugsgebühr(?:en)?|Kündigungsgebühr(?:en)?",
        "renewal": r"automatische[nr]? Verlängerung|verlängert sich automatisch",
        "adjustment": r"Preisanpassung(?:en)?|Preiserhöhung(?:en)?|Mietanpassung",
        "cancellation": r"Kündigung|Widerruf|Mindestlaufzeit",
        "credit": r"Zinssatz|Verzugszinsen|Effektivzins",
        "data": r"personenbezogene[nr]? Daten|Datenverarbeitung",
        "forum": r"Gerichtsstand|Schiedsverfahren|anwendbares Recht",
    },
    "it": {
        "penalty": r"penal[ei]|clausola penale|commission[ei] di recesso",
        "renewal": r"rinnovo automatico|tacito rinnovo",
        "adjustment": r"adeguamento del (?:prezzo|canone)|indicizzazione",
        "cancellation": r"recesso|disdetta|durata minima",
        "credit": r"tass[oi] (?:di interesse|d[’']interesse)|interessi di mora|oneri finanziari",
        "data": r"dati personali|trattamento dei dati",
        "forum": r"foro competente|arbitrato|legge applicabile",
    },
}
