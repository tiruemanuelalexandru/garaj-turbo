-- Se ruleaza in baza de date garaj_turbo (conectat ca postgres), dupa 2_produse.sql.
-- Atentie: daca se ruleaza din nou, sterge toti utilizatorii.

DROP TABLE IF EXISTS accesari;
DROP TABLE IF EXISTS utilizatori;
DROP TYPE IF EXISTS rol_utilizator;

CREATE TYPE rol_utilizator AS ENUM ('admin', 'moderator', 'comun');

CREATE TABLE utilizatori (
	id SERIAL PRIMARY KEY,
	username VARCHAR(30) UNIQUE NOT NULL,
	nume VARCHAR(50) NOT NULL,
	prenume VARCHAR(50) NOT NULL,
	email VARCHAR(100) NOT NULL,
	parola VARCHAR(128) NOT NULL,                        -- criptata: 64 de octeti in baza 16
	salt VARCHAR(32) NOT NULL,                           -- diferit pentru fiecare utilizator
	data_nasterii DATE,
	data_inregistrarii TIMESTAMP NOT NULL DEFAULT current_timestamp,
	culoare_chat VARCHAR(20) NOT NULL DEFAULT 'black',
	rol rol_utilizator NOT NULL DEFAULT 'comun',
	blocat BOOLEAN NOT NULL DEFAULT FALSE,
	imagine VARCHAR(200),                                -- doar calea catre imagine
	token1 VARCHAR(10),                                  -- cele doua siruri din linkul de confirmare
	token2 VARCHAR(130),
	confirmat_mail BOOLEAN NOT NULL DEFAULT FALSE
);

-- paginile accesate; de aici aflam cine e online
CREATE TABLE accesari (
	id SERIAL PRIMARY KEY,
	ip VARCHAR(50) NOT NULL,
	id_utilizator INT REFERENCES utilizatori(id) ON DELETE CASCADE, -- null daca nu e logat
	pagina VARCHAR(500) NOT NULL,
	data_accesare TIMESTAMP NOT NULL DEFAULT current_timestamp
);

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO garaj;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO garaj;

-- Dupa ce doi utilizatori s-au inregistrat pe site, ii facem admini:
-- UPDATE utilizatori SET rol = 'admin' WHERE username IN ('primul', 'al_doilea');
