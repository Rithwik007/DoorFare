export const evidenceReasons = Object.freeze({
  time: Object.freeze([
    'single_source', 'sources_agree', 'disagreement_conservative_bound', 'no_evidence'
  ] as const),
  ledger: Object.freeze([
    'indicative_exact', 'estimated_range', 'missing_fare', 'walk_no_cost'
  ] as const),
  errors: Object.freeze([
    'invalid_time_input', 'invalid_journey', 'inverted_range', 'paise_overflow', 'paise_unsafe'
  ] as const)
});
