const Drepturi = require("./drepturi.js");

/** Clasa de baza pentru roluri. */
class Rol {
	/** @returns {string} codul rolului, asa cum apare in baza de date */
	static get tip() { return "generic"; }

	constructor() {
		/** @type {string} */
		this.cod = this.constructor.tip; // this.constructor e clasa obiectului: RolAdmin, RolClient...
	}

	/** @returns {Symbol[]} lista drepturilor rolului */
	get drepturi() { return []; }

	/**
	 * Verifica daca rolul are un drept.
	 * @param {Symbol} drept O valoare din Drepturi
	 * @returns {boolean}
	 */
	areDreptul(drept) {
		return this.drepturi.includes(drept);
	}
}

/** Administratorul are toate drepturile. */
class RolAdmin extends Rol {
	static get tip() { return "admin"; }
	get drepturi() { return Object.values(Drepturi); }
}

/** Moderatorul are toate drepturile legate de utilizatori, dar niciunul legat de produse. */
class RolModerator extends Rol {
	static get tip() { return "moderator"; }
	get drepturi() {
		return [
			Drepturi.vizualizareUtilizatori,
			Drepturi.blocareUtilizatori,
			Drepturi.stergereUtilizatori,
			Drepturi.modificareProfil
		];
	}
}

/** Clientul logat poate cumpara si isi poate modifica profilul. */
class RolClient extends Rol {
	static get tip() { return "comun"; }
	get drepturi() {
		return [
			Drepturi.cumparareProduse,
			Drepturi.modificareProfil
		];
	}
}

/** Design pattern Factory: creeaza obiectul potrivit, fara ca restul programului sa stie ce clase exista. */
class RolFactory {
	/**
	 * @param {string} tip Codul rolului: "admin", "moderator" sau "comun"
	 * @returns {Rol}
	 */
	static creeazaRol(tip) {
		switch (tip) {
			case RolAdmin.tip: return new RolAdmin();
			case RolModerator.tip: return new RolModerator();
			case RolClient.tip: return new RolClient();
			default: throw new Error("Nu exista rolul " + tip);
		}
	}
}

module.exports = { Rol, RolFactory };
