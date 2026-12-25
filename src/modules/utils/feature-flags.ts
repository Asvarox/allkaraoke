// https://eu.posthog.com/project/281/feature_flags?tab=overview
export const FeatureFlags = {
  InitialInputLag: 'initial_input_lag',
  CalibrationBeforeFirstSong: 'calibration_before_first_song',
  LeaderboardBackfill: 'leaderboard_backfill',
  Instrumentals: 'instrumentals',
  Christmas: 'christmas',
  RustPitchDetection: 'rust_pitch_detection',
  BuyMeACoffee: 'buy_me_a_coffee',
  PaintBeforeViewTransition: 'paint_before_view_transition',
  ArtistSections: 'artist_sections',
  Wrapped: 'wrapped',
} as const;
