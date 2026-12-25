-- Six real gestures to work with. Safe to run again.
-- Some have no translation or no description, to see what happens then.
INSERT INTO gesture (id, slug, legacy_id, video, published, updated_at) VALUES
  ('7afb2ea3-612f-893d-be5c-0ae86188d4b9', 'aap', 'jd71qh878rqbccj1adn3hzhxd9808mw0', 'videos/Cc9xKuj02H3aPv6o8weE3zhHTREnZxDLBXDF593gWOB4.mp4', 1, 1798106400000),
  ('6cd41225-7e7d-8361-8ad4-4562b4ea4bf5', 'appel', 'jd7ejyce6dj4cmbat7skzg58h1809c2z', 'videos/Q8Y3BpcPPFNvVT5daRHkHzYdJ55Ne0002NPmIoCGCCYp00.mp4', 1, 1798106400000),
  ('0d7c483a-bb7a-8c4d-b670-b4035e880ff3', 'drinken', 'jd72qc8qwnsv28nndjvffh572180974e', 'videos/76h300HFwEtg001wHSYUqATZew00BQERQ8anp1ZFkHctFk.mp4', 1, 1798106400000),
  ('f26678d1-3d83-824c-b348-b015f8d04eaa', 'eten', 'jd77nnnqwe24vyx004db0agjbs809w6t', 'videos/NIOvsgJgTq2uIAlg00l2i9UOsNGMiDlcYM00pqhEZjHWs.mp4', 1, 1798106400000),
  ('e71875a4-f966-8cae-841e-2f362f285e50', 'mama', 'jd7f59ynrv33vrhdewq5714nzd8091yt', 'videos/O56mHSKYOOO00c02pDGQx6pYbpIVZ014AiSdXn37eJm9500.mp4', 1, 1798106400000),
  ('a2255ed4-6945-8b15-9524-e7949d8abc2d', 'slapen', 'jd71f5c3e3cxccynpsyaeg77d1809wrr', 'videos/FAZIPHNEbjDx00XTkREIjrlMvv8uYNOiSOOIgM6Kj7II.mp4', 1, 1798106400000)
ON CONFLICT DO NOTHING;

INSERT INTO gesture_text (gesture_id, locale, name, sort_name, description, keywords) VALUES
  ('7afb2ea3-612f-893d-be5c-0ae86188d4b9', 'nl', 'Aap', 'aap', 'Een dier dat graag klimt.', 'gorilla, chimpansee'),
  ('7afb2ea3-612f-893d-be5c-0ae86188d4b9', 'en', 'Monkey', 'monkey', 'An animal that loves to climb.', 'gorilla, ape'),
  ('7afb2ea3-612f-893d-be5c-0ae86188d4b9', 'fr', 'Singe', 'singe', 'Un animal qui aime grimper.', 'gorille, chimpanzé'),
  ('6cd41225-7e7d-8361-8ad4-4562b4ea4bf5', 'nl', 'Appel', 'appel', '', 'jonagold, pink lady'),
  ('6cd41225-7e7d-8361-8ad4-4562b4ea4bf5', 'en', 'Apple', 'apple', '', ''),
  ('6cd41225-7e7d-8361-8ad4-4562b4ea4bf5', 'fr', 'Pomme', 'pomme', '', ''),
  ('0d7c483a-bb7a-8c4d-b670-b4035e880ff3', 'nl', 'Drinken', 'drinken', '', ''),
  ('0d7c483a-bb7a-8c4d-b670-b4035e880ff3', 'en', 'To drink', 'to drink', '', ''),
  ('f26678d1-3d83-824c-b348-b015f8d04eaa', 'nl', 'Eten', 'eten', 'Iets in je mond steken en opeten.', 'smullen'),
  ('f26678d1-3d83-824c-b348-b015f8d04eaa', 'fr', 'Manger', 'manger', '', 'dévorer'),
  ('e71875a4-f966-8cae-841e-2f362f285e50', 'nl', 'Mama', 'mama', '', 'moeder, moeke'),
  ('a2255ed4-6945-8b15-9524-e7949d8abc2d', 'nl', 'Slapen', 'slapen', '', '')
ON CONFLICT DO NOTHING;

INSERT INTO category (id, slug, name_nl, name_en, name_fr, position) VALUES
  ('451d5483-0b44-8b36-b5eb-299bd033eb57', 'acties', 'acties', 'actions', 'actions', 0),
  ('875ad631-1d07-84ba-b6a0-f29f7db227a1', 'dieren', 'dieren', 'animals', 'animaux', 2),
  ('1cf168ff-5d9b-80bf-95dd-3758223ed6e3', 'personen', 'personen', NULL, NULL, 17),
  ('053c7029-bca0-81a1-a82b-3ef458147fb6', 'voeding-keuken', 'voeding & keuken', 'food & kitchen', NULL, 25)
ON CONFLICT DO NOTHING;

INSERT INTO gesture_category (gesture_id, category_id) VALUES
  ('7afb2ea3-612f-893d-be5c-0ae86188d4b9', '875ad631-1d07-84ba-b6a0-f29f7db227a1'),
  ('6cd41225-7e7d-8361-8ad4-4562b4ea4bf5', '053c7029-bca0-81a1-a82b-3ef458147fb6'),
  ('0d7c483a-bb7a-8c4d-b670-b4035e880ff3', '053c7029-bca0-81a1-a82b-3ef458147fb6'),
  ('0d7c483a-bb7a-8c4d-b670-b4035e880ff3', '451d5483-0b44-8b36-b5eb-299bd033eb57'),
  ('f26678d1-3d83-824c-b348-b015f8d04eaa', '053c7029-bca0-81a1-a82b-3ef458147fb6'),
  ('f26678d1-3d83-824c-b348-b015f8d04eaa', '451d5483-0b44-8b36-b5eb-299bd033eb57'),
  ('e71875a4-f966-8cae-841e-2f362f285e50', '1cf168ff-5d9b-80bf-95dd-3758223ed6e3'),
  ('a2255ed4-6945-8b15-9524-e7949d8abc2d', '451d5483-0b44-8b36-b5eb-299bd033eb57')
ON CONFLICT DO NOTHING;
