/**
 * Drepturile posibile pe site. Symbol creeaza o valoare unica, deci doua drepturi nu pot fi confundate.
 * @typedef {Object} Drepturi
 * @property {Symbol} vizualizareUtilizatori Dreptul de a intra pe pagina cu tabelul de utilizatori
 * @property {Symbol} blocareUtilizatori Dreptul de a bloca si debloca utilizatori
 * @property {Symbol} stergereUtilizatori Dreptul de a sterge conturile altor utilizatori
 * @property {Symbol} adaugareProduse Dreptul de a adauga produse
 * @property {Symbol} modificareProduse Dreptul de a modifica produse
 * @property {Symbol} stergereProduse Dreptul de a sterge produse
 * @property {Symbol} cumparareProduse Dreptul de a cumpara produse
 * @property {Symbol} modificareProfil Dreptul de a modifica propriul profil
 */

/** @type {Drepturi} */
const Drepturi = {
	vizualizareUtilizatori: Symbol("vizualizareUtilizatori"),
	blocareUtilizatori: Symbol("blocareUtilizatori"),
	stergereUtilizatori: Symbol("stergereUtilizatori"),
	adaugareProduse: Symbol("adaugareProduse"),
	modificareProduse: Symbol("modificareProduse"),
	stergereProduse: Symbol("stergereProduse"),
	cumparareProduse: Symbol("cumparareProduse"),
	modificareProfil: Symbol("modificareProfil")
};

module.exports = Drepturi;
