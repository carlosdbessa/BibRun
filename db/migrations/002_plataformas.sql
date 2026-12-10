-- BibRun — novas plataformas de cronometragem (dez/2026). Seguro correr mais do que uma vez.
INSERT INTO source_platform (code, name, website) VALUES
    ('timingsense',    'Timingsense / Sportmaniacs', 'https://www.timingsense.com'),
    ('sinctime',       'SincTime',                   'https://www.sinctime.com'),
    ('waitastart',     'WaitAStart',                 'https://waitastart.com'),
    ('runporto',       'Runporto',                   'https://www.runporto.com'),
    ('recordepessoal', 'Recorde Pessoal',            'https://www.recordepessoal.pt')
ON CONFLICT (code) DO NOTHING;
