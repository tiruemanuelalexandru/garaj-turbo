-- Se ruleaza o singura data, conectat ca postgres (in pgAdmin: Query Tool pe baza "postgres").
-- Cele doua comenzi se ruleaza pe rand: CREATE DATABASE nu poate fi rulat impreuna cu alte comenzi.

CREATE USER garaj WITH ENCRYPTED PASSWORD 'garaj';

CREATE DATABASE garaj_turbo ENCODING 'UTF-8' TEMPLATE template0;
