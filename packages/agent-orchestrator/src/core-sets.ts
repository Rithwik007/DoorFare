// Generated from the public @doorfare/core TypeScript unions with the workspace compiler.
// test/sets.test.ts checks both directions of each union on every strict build.
export const coreSets = Object.freeze({
  ReasonCode: Object.freeze(["arrival_unavailable","backup_available","bus_too_early","connection_unknown","earliest_feasible_chosen","fare_summary","gate_comparison","invalid_arrival","later_departure_chosen","no_backup","no_feasible_option","scenario_arrival","single_source","source_disagreement_later_wins"] as const),
  Basis: Object.freeze(["estimated","missing","observed","published","scheduled"] as const),
  Mode: Object.freeze(["intercity_bus","local_bus","metro","personal_lift","walk"] as const),
  ReservationState: Object.freeze(["cancelled","provider_verified","ticket_imported","unknown","user_says_booked","walk_up_intended"] as const),
  Tracking: Object.freeze(["feed_matched","inferred","phone_location","timetable_only","unavailable"] as const),
  Plan: Object.freeze(["active","completed","draft","ended","saved"] as const),
  Progress: Object.freeze(["alighted","approaching","onboard","skipped","upcoming"] as const),
  PlanResult: Object.freeze(["no_feasible","recommended","unresolved_arrival"] as const)
});
