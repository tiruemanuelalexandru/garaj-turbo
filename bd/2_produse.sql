-- Se ruleaza in baza de date garaj_turbo (conectat ca postgres). Se poate rula din nou: sterge si reface tabelul.

DROP TABLE IF EXISTS produse;
DROP TYPE IF EXISTS categorie_produs;
DROP TYPE IF EXISTS utilizare_produs;

CREATE TYPE categorie_produs AS ENUM ('motor', 'evacuare', 'suspensie', 'jante', 'estetic');
CREATE TYPE utilizare_produs AS ENUM ('strada', 'sport', 'circuit');

CREATE TABLE produse (
	id SERIAL PRIMARY KEY,
	nume VARCHAR(60) UNIQUE NOT NULL,
	descriere TEXT NOT NULL,
	imagine VARCHAR(200) NOT NULL,                    -- doar numele fisierului
	categorie categorie_produs NOT NULL,              -- categoria mare
	utilizare utilizare_produs NOT NULL,              -- subcategoria
	pret NUMERIC(8, 2) NOT NULL CHECK (pret > 0),
	greutate NUMERIC(5, 1) NOT NULL CHECK (greutate > 0), -- in kg
	data_adaugare DATE NOT NULL DEFAULT current_date,
	culoare VARCHAR(30) NOT NULL,                     -- o singura valoare
	materiale VARCHAR(200) NOT NULL,                  -- mai multe valori, separate prin virgula
	montaj_inclus BOOLEAN NOT NULL DEFAULT FALSE,
	garantie_luni INT NOT NULL DEFAULT 24             -- apare doar pe pagina produsului
);

INSERT INTO produse (nume, descriere, imagine, categorie, utilizare, pret, greutate, data_adaugare, culoare, materiale, montaj_inclus, garantie_luni) VALUES
('Turbina hibrida', 'Turbina mai mare decat cea de serie, pentru motoare turbo de 2 litri. Are nevoie de remapare ECU.', 'turbina.jpg', 'motor', 'sport', 4200, 9.5, '2026-03-14', 'argintiu', 'otel, aluminiu', TRUE, 24),
('Axe cu came sport', 'Set de doua axe cu came, cu deschidere mai lunga a supapelor. Creste puterea la turatii inalte.', 'axe-came.jpg', 'motor', 'circuit', 1800, 5.2, '2025-11-02', 'argintiu', 'otel', FALSE, 12),
('Galerie de admisie', 'Galerie cu canale largi, pentru un flux mai bun de aer. Se potriveste la motoare V6.', 'galerie-admisie.jpg', 'motor', 'sport', 950, 6.8, '2026-01-20', 'argintiu', 'aluminiu', FALSE, 24),
('Capac de motor din carbon', 'Capac usor din fibra de carbon. Rezista la caldura si arata bine cand ridici capota.', 'capac-carbon.jpg', 'motor', 'strada', 600, 1.1, '2026-06-05', 'negru', 'fibra de carbon, rasina', FALSE, 12),

('Galerie de evacuare 4 in 1', 'Cele patru tevi se unesc intr-una singura. Gazele ies mai repede si motorul raspunde mai bine.', 'galerie-evacuare.jpg', 'evacuare', 'sport', 1250, 7.4, '2025-09-18', 'alb', 'otel, ceramica', TRUE, 24),
('Galerie de evacuare V12', 'Galerie sudata manual, pentru motoare V12 pregatite de curse. Zgomot puternic, nu e pentru oras.', 'galerie-v12.jpg', 'evacuare', 'circuit', 5400, 14.6, '2026-08-30', 'argintiu', 'otel, titan', TRUE, 12),
('Toba sport dubla', 'Toba finala cu doua iesiri patrate. Sunet mai grav, dar in limita legala.', 'toba-dubla.jpg', 'evacuare', 'strada', 1250, 11.3, '2026-04-11', 'argintiu', 'otel', TRUE, 24),

('Suspensie reglabila', 'Set de patru amortizoare cu filet. Reglezi inaltimea si duritatea in 16 trepte.', 'suspensie-reglabila.png', 'suspensie', 'sport', 3100, 18.0, '2026-02-07', 'portocaliu', 'otel, aluminiu', TRUE, 36),
('Arcuri scurte', 'Set de patru arcuri care coboara masina cu 30 mm. Pastrezi amortizoarele de serie.', 'arcuri-scurte.png', 'suspensie', 'strada', 780, 8.9, '2025-12-01', 'albastru', 'otel', FALSE, 24),
('Bara stabilizatoare', 'Bara mai groasa pentru puntea din spate. Masina se inclina mai putin in curbe.', 'bara-stabilizatoare.png', 'suspensie', 'circuit', 600, 4.7, '2026-07-22', 'portocaliu', 'otel, cauciuc', FALSE, 24),
('Amortizor hidraulic clasic', 'Amortizor reconditionat pentru masini de epoca. Verificat si umplut cu ulei nou.', 'amortizor-clasic.jpg', 'suspensie', 'strada', 320, 3.2, '2025-10-10', 'gri', 'fonta, cauciuc', FALSE, 6),

('Janta cu 20 de spite', 'Janta de 18 inch cu spite subtiri. Se spala mai greu, dar se racesc bine franele.', 'janta-20-spite.jpg', 'jante', 'strada', 780, 9.8, '2026-05-16', 'argintiu', 'aluminiu', FALSE, 24),
('Janta forjata cu spite duble', 'Janta forjata de 19 inch, cu 30% mai usoara decat una turnata.', 'janta-forjata.jpg', 'jante', 'circuit', 2400, 7.1, '2026-09-03', 'argintiu', 'aluminiu, magneziu', FALSE, 36),
('Janta cu 7 spite', 'Janta de 18 inch, potrivita pentru berline. Vopsea rezistenta la sare.', 'janta-7-spite.jpg', 'jante', 'strada', 690, 10.4, '2025-08-25', 'auriu', 'aluminiu', TRUE, 24),
('Janta clasica', 'Janta de 15 inch cu aspect de epoca, pentru masini din anii 80.', 'janta-clasica.jpg', 'jante', 'strada', 450, 8.3, '2026-01-09', 'gri', 'aluminiu', FALSE, 12),

('Eleron spate', 'Eleron montat pe portbagaj. Apasa spatele masinii pe drum la viteza mare.', 'eleron-spate.jpg', 'estetic', 'sport', 890, 4.4, '2026-03-28', 'negru', 'plastic, fibra de sticla', TRUE, 12),
('Scaun sport cu centuri', 'Scaun tip cupa, cu centuri in sase puncte. Te tine bine in curbe.', 'scaun-sport.jpg', 'estetic', 'circuit', 2400, 12.5, '2026-10-19', 'rosu', 'fibra de sticla, textil, otel', TRUE, 24),
('Volan sport din piele', 'Volan cu diametru mic, imbracat in piele. Se monteaza doar la masini fara airbag in volan.', 'volan-sport.jpg', 'estetic', 'sport', 540, 1.6, '2025-11-27', 'negru', 'piele, aluminiu', FALSE, 12);

-- drepturile utilizatorului folosit de site
GRANT ALL PRIVILEGES ON DATABASE garaj_turbo TO garaj;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO garaj;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO garaj;
