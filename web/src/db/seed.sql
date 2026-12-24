-- One gesture to start with. Safe to run again.
-- The playback id is a stand-in test video, not the real gesture.
INSERT INTO gesture (id, slug, video_playback_id, published, updated_at) VALUES
  ('hallo', 'hallo', 'VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU', 1, 1798106400000)
ON CONFLICT DO NOTHING;

INSERT INTO gesture_text (gesture_id, locale, name, sort_name, description, keywords) VALUES
  ('hallo', 'nl', 'Hallo', 'hallo', 'Iemand begroeten.', 'hoi'),
  ('hallo', 'en', 'Hello', 'hello', 'Greeting someone.', 'hi'),
  ('hallo', 'fr', 'Bonjour', 'bonjour', 'Saluer quelqu''un.', 'salut')
ON CONFLICT DO NOTHING;
