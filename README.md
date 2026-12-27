# Garaj Turbo

Site pentru o firma virtuala de tuning auto. Proiect pentru Tehnici Web, facut cu Node.js, Express, EJS, SASS, Bootstrap si PostgreSQL.

## Pornire

1. Instaleaza pachetele (doar prima data):

   ```
   npm install
   ```

2. Creeaza baza de date (doar prima data). In pgAdmin, conectat ca `postgres`:
   - pe baza `postgres`, ruleaza pe rand cele doua comenzi din `bd/1_baza_de_date.sql`;
   - pe baza `garaj_turbo`, ruleaza `bd/2_produse.sql`, apoi `bd/3_utilizatori.sql`.

3. Porneste serverul:

   ```
   node index.js
   ```

   Site-ul este la http://localhost:8080. Oprire: Ctrl+C.

## E-mailuri

Copiaza `config-mail.exemplu.json` ca `config-mail.json` si completeaza adresa de Gmail si o parola de aplicatie. Fisierul nu se urca pe GitHub. Daca lipseste, mailurile se salveaza in folderul `temp`, de unde se pot deschide in browser.

## Administratori

Dupa ce te inregistrezi pe site:

```sql
UPDATE utilizatori SET rol = 'admin' WHERE username = 'numele_tau';
```
