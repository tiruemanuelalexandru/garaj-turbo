const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const AccesBD = require("./accesbd.js");
const { RolFactory } = require("./roluri.js");

/** Un utilizator al site-ului. Proprietatile corespund coloanelor din tabelul utilizatori. */
class Utilizator {
	static tabel = "utilizatori";
	static numeDomeniu = "localhost:8080";
	static campuri = ["username", "nume", "prenume", "email", "parola", "salt", "data_nasterii", "culoare_chat", "rol", "blocat", "imagine", "token1", "token2", "confirmat_mail"];

	/**
	 * Toate proprietatile au valori implicite, deci constructorul merge si fara parametri.
	 * @param {Object} [date] Un obiect cu datele utilizatorului, de exemplu un rand din tabel
	 */
	constructor({ id, username = "", nume = "", prenume = "", email = "", parola = "", salt, data_nasterii = null, data_inregistrarii,
		culoare_chat = "black", rol = "comun", blocat = false, imagine = null, token1, token2, confirmat_mail = false } = {}) {
		this.id = id;
		this.username = username;
		this.nume = nume;
		this.prenume = prenume;
		this.email = email;
		this.parola = parola;
		this.salt = salt;
		this.data_nasterii = data_nasterii;
		this.data_inregistrarii = data_inregistrarii;
		this.culoare_chat = culoare_chat;
		this.rol = RolFactory.creeazaRol(rol);
		this.blocat = blocat;
		this.imagine = imagine;
		this.token1 = token1;
		this.token2 = token2;
		this.confirmat_mail = confirmat_mail;
	}

	// ==================== verificari ====================

	/**
	 * Litera mare, apoi litere mici; numele pot fi mai multe, separate prin spatiu sau cratima.
	 * @param {string} nume
	 * @returns {boolean}
	 */
	static verificaNume(nume) {
		return /^\p{Lu}\p{Ll}+([ -]\p{Lu}\p{Ll}+)*$/u.test(nume);
	}

	/**
	 * Intre 3 si 30 de litere mici fara diacritice, cifre sau underscore.
	 * Doar litere mici, pentru ca pe Windows folderele de poze "Ion" si "ion" ar fi acelasi folder.
	 * @param {string} username
	 * @returns {boolean}
	 */
	static verificaUsername(username) {
		return /^[a-z0-9_]{3,30}$/.test(username);
	}

	/**
	 * Inainte de @: litere, cifre, cratima, underscore; dupa @: litere si cifre, punct, 2 sau 3 litere.
	 * @param {string} email
	 * @returns {boolean}
	 */
	static verificaEmail(email) {
		return /^[A-Za-z0-9_-]+@[A-Za-z0-9]+\.[A-Za-z]{2,3}$/.test(email);
	}

	/**
	 * Minim 8 caractere, dintre care cel putin o cifra.
	 * @param {string} parola
	 * @returns {boolean}
	 */
	static verificaParola(parola) {
		return parola.length >= 8 && /\d/.test(parola);
	}

	/**
	 * Utilizatorul trebuie sa aiba cel putin 14 ani. Data nu e obligatorie.
	 * @param {string} data In formatul an-luna-zi
	 * @returns {boolean}
	 */
	static verificaDataNasterii(data) {
		if (!data)
			return true;
		let limita = new Date();
		limita.setFullYear(limita.getFullYear() - 14);
		return new Date(data) <= limita; // pentru o data gresita comparatia da false
	}

	/**
	 * Verifica toate datele, in afara de parola.
	 * @returns {string[]} Mesajele de eroare; vector gol daca totul e corect
	 */
	verificaDate() {
		let erori = [];
		if (!Utilizator.verificaNume(this.nume))
			erori.push("Numele trebuie sa inceapa cu litera mare si sa aiba doar litere.");
		if (!Utilizator.verificaNume(this.prenume))
			erori.push("Prenumele trebuie sa inceapa cu litera mare si sa aiba doar litere.");
		if (!Utilizator.verificaUsername(this.username))
			erori.push("Username-ul trebuie sa aiba 3-30 de litere mici fara diacritice, cifre sau underscore.");
		if (!Utilizator.verificaEmail(this.email))
			erori.push("Adresa de e-mail nu e corecta.");
		if (!Utilizator.verificaDataNasterii(this.data_nasterii))
			erori.push("Trebuie sa ai cel putin 14 ani.");
		if (!/^#[0-9a-f]{6}$/i.test(this.culoare_chat) && this.culoare_chat != "black")
			erori.push("Culoarea pentru chat nu e corecta.");
		return erori;
	}

	// ==================== parola ====================

	/**
	 * Cripteaza parola. Saltul e un sir aleator, diferit pentru fiecare utilizator, deci doua parole egale arata diferit in tabel.
	 * @param {string} parola
	 * @param {string} salt
	 * @returns {string}
	 */
	static cripteazaParola(parola, salt) {
		return crypto.scryptSync(parola, salt, 64).toString("hex");
	}

	/**
	 * Criptarea nu se poate inversa: criptam parola primita cu acelasi salt si comparam rezultatele.
	 * @param {string} parola
	 * @returns {boolean}
	 */
	areParola(parola) {
		return Utilizator.cripteazaParola(String(parola), this.salt) == this.parola;
	}

	/**
	 * Schimba parola obiectului curent (nu si in tabel).
	 * @param {string} parola Parola necriptata
	 */
	seteazaParola(parola) {
		this.salt = crypto.randomBytes(16).toString("hex");
		this.parola = Utilizator.cripteazaParola(parola, this.salt);
	}

	// ==================== baza de date ====================

	/**
	 * Inregistreaza utilizatorul in tabel. Parola trebuie sa fie deja criptata cu seteazaParola.
	 * @returns {Promise<void>}
	 * @throws {Error} Daca username-ul exista deja
	 */
	async salvareUtilizator() {
		if (await Utilizator.getUtilizDupaUsernameAsync(this.username))
			throw new Error("Username-ul " + this.username + " exista deja.");

		let rez = await AccesBD.getInstanta().insert({
			tabel: Utilizator.tabel,
			campuri: Utilizator.campuri,
			valori: Utilizator.campuri.map(camp => camp == "rol" ? this.rol.cod : this[camp])
		});
		this.id = rez.rows[0].id;
	}

	/**
	 * Modifica utilizatorul in tabel si in obiectul curent.
	 * @param {Object} dateNoi Doar campurile care se schimba, de exemplu {blocat: true}
	 * @returns {Promise<void>}
	 * @throws {Error} Daca utilizatorul nu exista
	 */
	async modifica(dateNoi) {
		let rez = await AccesBD.getInstanta().update({
			tabel: Utilizator.tabel,
			campuri: Object.keys(dateNoi),
			valori: Object.values(dateNoi),
			conditii: ["id = $1"],
			parametri: [this.id]
		});
		if (rez.rowCount == 0)
			throw new Error("Utilizatorul nu exista.");
		for (let camp in dateNoi)
			this[camp] = camp == "rol" ? RolFactory.creeazaRol(dateNoi.rol) : dateNoi[camp];
	}

	/**
	 * Sterge utilizatorul din tabel.
	 * @returns {Promise<void>}
	 * @throws {Error} Daca utilizatorul nu exista
	 */
	async sterge() {
		let rez = await AccesBD.getInstanta().delete({ tabel: Utilizator.tabel, conditii: ["id = $1"], parametri: [this.id] });
		if (rez.rowCount == 0)
			throw new Error("Utilizatorul nu exista.");
	}

	/**
	 * @callback ProceseazaUtilizator
	 * @param {Utilizator} utilizator Utilizatorul gasit sau null
	 * @param {Object} obParam Obiectul primit de getUtilizDupaUsername
	 * @param {Error} err Eroarea sau null
	 */

	/**
	 * Cauta un utilizator dupa username, cu callback.
	 * @param {string} username
	 * @param {Object} obParam Date de care are nevoie callback-ul, de exemplu parola introdusa la login
	 * @param {ProceseazaUtilizator} callback
	 */
	static getUtilizDupaUsername(username, obParam, callback) {
		Utilizator.cauta({ username: username }, function (err, lista) {
			callback(err || lista.length == 0 ? null : lista[0], obParam, err);
		});
	}

	/**
	 * Cauta un utilizator dupa username.
	 * @param {string} username
	 * @returns {Promise<Utilizator>} Utilizatorul sau null
	 */
	static async getUtilizDupaUsernameAsync(username) {
		let lista = await Utilizator.cautaAsync({ username: username });
		return lista.length > 0 ? lista[0] : null;
	}

	/**
	 * Pregateste obiectul pentru select; proprietatile nedefinite nu intra in conditii.
	 * @param {Object} obParam De exemplu {username: "ionel", blocat: false}
	 * @returns {Object}
	 */
	static #obiectCautare(obParam) {
		let campuri = Object.keys(obParam).filter(camp => obParam[camp] !== undefined);
		return {
			tabel: Utilizator.tabel,
			conditii: campuri.map((camp, i) => camp + " = $" + (i + 1)),
			parametri: campuri.map(camp => obParam[camp]),
			ordine: "data_inregistrarii"
		};
	}

	/**
	 * Cauta utilizatorii care au valorile din obParam, cu callback.
	 * @param {Object} obParam
	 * @param {function(Error, Utilizator[]): void} callback
	 */
	static cauta(obParam, callback) {
		AccesBD.getInstanta().select(Utilizator.#obiectCautare(obParam), function (err, rez) {
			callback(err || null, err ? [] : rez.rows.map(rand => new Utilizator(rand)));
		});
	}

	/**
	 * Varianta asincrona pentru cauta.
	 * @param {Object} obParam
	 * @returns {Promise<Utilizator[]>} Lista poate fi goala
	 */
	static async cautaAsync(obParam) {
		let rez = await AccesBD.getInstanta().selectAsync(Utilizator.#obiectCautare(obParam));
		return rez.rows.map(rand => new Utilizator(rand));
	}

	// ==================== altele ====================

	/**
	 * Verifica un drept, in functie de rolul utilizatorului.
	 * @param {Symbol} drept O valoare din Drepturi
	 * @returns {boolean}
	 */
	areDreptul(drept) {
		return this.rol.areDreptul(drept);
	}

	/**
	 * Trimite un e-mail utilizatorului. Contul de pe care se trimite e in config-mail.json, care nu se urca pe GitHub.
	 * Daca fisierul lipseste, mailul se salveaza in folderul temp, ca site-ul sa poata fi testat.
	 * @param {string} subiect
	 * @param {string} mesajText Varianta pentru programele de mail fara HTML
	 * @param {string} mesajHtml
	 * @param {Object[]} [atasamente]
	 * @returns {Promise<void>}
	 */
	async trimiteMail(subiect, mesajText, mesajHtml, atasamente = []) {
		let caleConfig = path.join(__dirname, "..", "config-mail.json");

		if (!fs.existsSync(caleConfig)) {
			let caleMail = path.join(__dirname, "..", "temp", "mail_" + this.username + "_" + Date.now() + ".html");
			fs.writeFileSync(caleMail, "<meta charset='UTF-8'><p>Catre: " + this.email + "<br>Subiect: " + subiect + "</p>" + mesajHtml);
			console.log("Nu exista config-mail.json, deci mailul e in " + caleMail);
			return;
		}

		let config = JSON.parse(fs.readFileSync(caleConfig, "utf-8"));
		let transport = nodemailer.createTransport({ service: "gmail", auth: { user: config.user, pass: config.parola_aplicatie } });
		await transport.sendMail({ from: config.user, to: this.email, subject: subiect, text: mesajText, html: mesajHtml, attachments: atasamente });
	}
}

module.exports = Utilizator;
