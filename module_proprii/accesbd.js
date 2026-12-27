const { Pool } = require("pg");

/**
 * @typedef {Object} ObiectQuery Datele din care se construieste o interogare
 * @property {string} tabel Numele tabelului
 * @property {string[]} [campuri] Numele coloanelor
 * @property {Array} [valori] Valorile coloanelor, in aceeasi ordine (doar la insert si update)
 * @property {string[]} [conditii] Conditiile din where, legate cu and, de exemplu ["pret > 50", "nume = $1"]
 * @property {Array} [parametri] Valorile pentru $1, $2... din conditii; pg le trimite separat de comanda, deci nu se poate face SQL injection
 * @property {string} [ordine] Ce se scrie dupa order by (doar la select)
 * @property {number} [limita] Numarul maxim de randuri (doar la select)
 */

/**
 * @callback QueryCallback
 * @param {Error} err Eroarea, daca interogarea nu a mers
 * @param {Object} rez Rezultatul; rez.rows e vectorul de randuri, rez.rowCount numarul lor
 */

/** Accesul la baza de date. Design pattern Singleton: exista o singura instanta, deci o singura conexiune. */
class AccesBD {
	/** @type {AccesBD} unica instanta a clasei */
	static instanta = null;
	#client = null;

	constructor() {
		if (AccesBD.instanta)
			throw new Error("Clasa AccesBD a fost deja instantiata. Foloseste AccesBD.getInstanta().");
	}

	/** Initializeaza conexiunea la baza de date locala. Portul e 5432, daca nu exista variabila de mediu PGPORT. */
	initLocal() {
		this.#client = new Pool({
			database: "garaj_turbo",
			user: "garaj",
			password: "garaj",
			host: "localhost"
		});
		// fara aceasta functie, oprirea bazei de date ar opri si serverul
		this.#client.on("error", eroare => console.error("Conexiunea la baza de date: " + eroare.message));
	}

	/** @returns {Pool} obiectul prin care se trimit cererile catre baza de date */
	get client() {
		return this.#client;
	}

	/**
	 * Creeaza instanta la primul apel; la urmatoarele o intoarce pe aceeasi.
	 * @returns {AccesBD}
	 */
	static getInstanta() {
		if (!AccesBD.instanta) {
			AccesBD.instanta = new AccesBD();
			AccesBD.instanta.initLocal();
		}
		return AccesBD.instanta;
	}

	/**
	 * Construieste partea de where a comenzii.
	 * @param {string[]} conditii
	 * @returns {string}
	 */
	static #where(conditii) {
		return conditii.length > 0 ? " where " + conditii.join(" and ") : "";
	}

	/**
	 * Selecteaza randuri dintr-un tabel.
	 * @param {ObiectQuery} obiect
	 * @param {QueryCallback} [callback] Daca lipseste, metoda intoarce un Promise
	 */
	select({ tabel, campuri = ["*"], conditii = [], parametri = [], ordine, limita }, callback) {
		let comanda = "select " + campuri.join(", ") + " from " + tabel + AccesBD.#where(conditii);
		if (ordine)
			comanda += " order by " + ordine;
		if (limita)
			comanda += " limit " + limita;
		return this.#client.query(comanda, parametri, callback);
	}

	/**
	 * Varianta asincrona pentru select.
	 * @param {ObiectQuery} obiect
	 * @returns {Promise<Object>} Rezultatul interogarii
	 */
	async selectAsync(obiect) {
		return await this.select(obiect);
	}

	/**
	 * Insereaza un rand si intoarce randul inserat.
	 * @param {ObiectQuery} obiect
	 * @param {QueryCallback} [callback] Daca lipseste, metoda intoarce un Promise
	 */
	insert({ tabel, campuri, valori }, callback) {
		let semne = valori.map((valoare, i) => "$" + (i + 1)); // ["$1", "$2", ...]
		let comanda = "insert into " + tabel + " (" + campuri.join(", ") + ") values (" + semne.join(", ") + ") returning *";
		return this.#client.query(comanda, valori, callback);
	}

	/**
	 * Modifica randurile care respecta conditiile.
	 * @param {ObiectQuery} obiect
	 * @param {QueryCallback} [callback] Daca lipseste, metoda intoarce un Promise
	 */
	update({ tabel, campuri, valori, conditii = [], parametri = [] }, callback) {
		// $1, $2... sunt folosite in conditii, deci valorile noi se numeroteaza dupa ele
		let setari = campuri.map((camp, i) => camp + " = $" + (parametri.length + i + 1));
		let comanda = "update " + tabel + " set " + setari.join(", ") + AccesBD.#where(conditii);
		return this.#client.query(comanda, [...parametri, ...valori], callback);
	}

	/**
	 * Sterge randurile care respecta conditiile.
	 * @param {ObiectQuery} obiect
	 * @param {QueryCallback} [callback] Daca lipseste, metoda intoarce un Promise
	 */
	delete({ tabel, conditii = [], parametri = [] }, callback) {
		return this.#client.query("delete from " + tabel + AccesBD.#where(conditii), parametri, callback);
	}
}

module.exports = AccesBD;
