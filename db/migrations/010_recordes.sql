-- ChipRun — recordes nacionais de Portugal (absolutos), por sexo, distância e tipo de prova.
-- Importados do Recordz (national-record.vercel.app) em dez 2026. Editáveis em /admin/recordes.
-- Correr uma vez no SQL Editor do Supabase. Pode voltar a correr-se: não duplica.

CREATE TABLE IF NOT EXISTS national_record (
    id           SERIAL PRIMARY KEY,
    sex          CHAR(1) NOT NULL CHECK (sex IN ('M', 'F')),
    event        TEXT NOT NULL,                 -- chave da distância (ver web/lib/records.ts): '800', 'milha', 'meia', 'hora', ...
    env          TEXT NOT NULL CHECK (env IN ('ar_livre', 'coberta', 'estrada')),
    mark_ms      INT CHECK (mark_ms > 0),       -- tempo em milissegundos (centésimos = múltiplos de 10)
    mark_m       INT CHECK (mark_m > 0),        -- só na prova da hora: metros percorridos
    athlete      TEXT NOT NULL,
    record_date  DATE,
    place        TEXT,
    competition  TEXT,
    source_url   TEXT,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by   TEXT,
    UNIQUE (sex, event, env),
    CHECK ((mark_ms IS NULL) <> (mark_m IS NULL))
);
ALTER TABLE national_record ENABLE ROW LEVEL SECURITY;

-- Recordes anteriores: quando um recorde cai, a marca antiga fica aqui.
CREATE TABLE IF NOT EXISTS national_record_history (
    id           SERIAL PRIMARY KEY,
    record_id    INT,
    sex          CHAR(1) NOT NULL,
    event        TEXT NOT NULL,
    env          TEXT NOT NULL,
    mark_ms      INT,
    mark_m       INT,
    athlete      TEXT NOT NULL,
    record_date  DATE,
    place        TEXT,
    competition  TEXT,
    source_url   TEXT,
    replaced_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    replaced_by  TEXT
);
ALTER TABLE national_record_history ENABLE ROW LEVEL SECURITY;

INSERT INTO national_record (sex, event, env, mark_ms, mark_m, athlete, record_date, place, competition) VALUES
-- Masculinos
('M', '800',      'ar_livre', 103860,  NULL, 'Isaac Nader',       '2025-06-18', 'Guadalajara, Espanha',    'Reunión Internacional Ciudad de Guadalajara'),
('M', '800',      'coberta',  106180,  NULL, 'Isaac Nader',       '2025-02-23', 'Pombal',                  'Campeonatos Nacionais'),
('M', '1500',     'ar_livre', 209370,  NULL, 'Isaac Nader',       '2025-06-24', 'Ostrava, Chéquia',        'Ostrava Golden Spike'),
('M', '1500',     'coberta',  212590,  NULL, 'Isaac Nader',       '2025-02-13', 'Liévin, França',          'Meeting Hauts-de-France Pas-de-Calais'),
('M', 'milha',    'ar_livre', 228250,  NULL, 'Isaac Nader',       '2025-06-13', 'Oslo, Noruega',           'Bislett Games'),
('M', 'milha',    'coberta',  232180,  NULL, 'Rui Silva',         '2001-02-15', 'Estocolmo, Suécia',       NULL),
('M', '2000',     'ar_livre', 294660,  NULL, 'Rui Silva',         '1999-09-07', 'Berlim, Alemanha',        NULL),
('M', '3000',     'ar_livre', 459690,  NULL, 'António Leitão',    '1983-08-26', 'Bruxelas, Bélgica',       'Memorial Van Damme'),
('M', '3000',     'coberta',  459440,  NULL, 'Rui Silva',         '2000-02-06', 'Estugarda, Alemanha',     'Sparkassen Cup'),
('M', '5000',     'ar_livre', 782860,  NULL, 'António Pinto',     '1998-08-12', 'Zurique, Suíça',          'Weltklasse Zürich'),
('M', '5000',     'coberta',  809750,  NULL, 'Duarte Gomes',      '2025-02-01', 'Boston, EUA',             'BU John Thomas Terrier Classic'),
('M', '10000',    'ar_livre', 1632470, NULL, 'António Pinto',     '1999-07-30', 'Estocolmo, Suécia',       'DN Galan'),
('M', 'hora',     'ar_livre', NULL,   20942, 'Dionísio Castro',   '1990-03-31', 'La Flèche, França',       NULL),
('M', '5k',       'estrada',  790000,  NULL, 'José Carlos Pinto', '2025-12-31', 'Barcelona, Espanha',      'Cursa dels Nassos'),
('M', '10k',      'estrada',  1656000, NULL, 'José Carlos Pinto', '2026-01-10', 'Valência, Espanha',       '10K Valencia'),
('M', '15k',      'estrada',  2589000, NULL, 'Dionísio Castro',   '1990-04-28', 'Lisboa',                  NULL),
('M', 'meia',     'estrada',  3580000, NULL, 'Samuel Barata',     '2023-10-23', 'Valência, Espanha',       'Medio Maratón Valencia'),
('M', 'maratona', 'estrada',  7596000, NULL, 'António Pinto',     '2000-04-16', 'Londres, Reino Unido',    'Maratona de Londres'),
-- Femininos
('F', '400',      'coberta',  52190,   NULL, 'Sofia Lavreshina',  '2026-01-31', 'Glasgow, Escócia',        'EAP Indoor International'),
('F', '800',      'ar_livre', 118940,  NULL, 'Carla Sacramento',  '1997-08-13', 'Zurique, Suíça',          'Weltklasse Zürich'),
('F', '800',      'coberta',  119800,  NULL, 'Patrícia Silva',    '2025-03-23', 'Nanjing, China',          'Mundiais de Pista Coberta'),
('F', '1500',     'ar_livre', 237710,  NULL, 'Carla Sacramento',  '1998-08-08', 'Mónaco',                  'Herculis'),
('F', '1500',     'coberta',  244110,  NULL, 'Carla Sacramento',  '2001-02-25', 'Liévin, França',          'Meeting Pas-de-Calais'),
('F', 'milha',    'ar_livre', 259510,  NULL, 'Salomé Afonso',     '2025-07-19', 'Londres, Reino Unido',    'Diamond League'),
('F', '2000',     'ar_livre', 337880,  NULL, 'Fernanda Ribeiro',  '1996-06-21', 'Lisboa',                  NULL),
('F', '3000',     'ar_livre', 500220,  NULL, 'Carla Sacramento',  '1999-08-04', 'Mónaco',                  'Herculis'),
('F', '3000',     'coberta',  516790,  NULL, 'Carla Sacramento',  '2002-02-17', 'Birmingham, Reino Unido', 'Aviva Indoor Grand Prix'),
('F', '5000',     'ar_livre', 876510,  NULL, 'Fernanda Ribeiro',  '1995-07-22', 'Hechtel, Bélgica',        NULL),
('F', '5000',     'coberta',  906520,  NULL, 'Fernanda Ribeiro',  '1996-02-07', 'Moscovo, Rússia',         'Russian Winter Meeting'),
('F', '10000',    'ar_livre', 1822880, NULL, 'Fernanda Ribeiro',  '2000-09-30', 'Sydney, Austrália',       'Jogos Olímpicos'),
('F', 'hora',     'ar_livre', NULL,   18027, 'Rosa Mota',         '1983-05-14', 'Lisboa',                  NULL),
('F', '5k',       'estrada',  921000,  NULL, 'Mariana Machado',   '2025-03-09', 'Braga',                   'Super 5 Km'),
('F', '10k',      'estrada',  1858000, NULL, 'Mariana Machado',   '2026-01-10', 'Valência, Espanha',       '10K Valencia'),
('F', '15k',      'estrada',  2900000, NULL, 'Aurora Cunha',      '1990-06-17', 'Portland, EUA',           NULL),
('F', 'meia',     'estrada',  4113000, NULL, 'Dulce Félix',       '2011-03-20', 'Lisboa',                  'Meia Maratona de Lisboa'),
('F', 'maratona', 'estrada',  8609000, NULL, 'Rosa Mota',         '1985-10-20', 'Chicago, EUA',            'Maratona de Chicago')
ON CONFLICT (sex, event, env) DO NOTHING;

-- Verificação: deve dar 36
SELECT count(*) AS recordes FROM national_record;
