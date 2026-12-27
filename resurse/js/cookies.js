const DURATA_BANNER = 12 * 60 * 60 * 1000; // jumatate de zi, in milisecunde; la prezentare: 6000

/**
 * Seteaza un cookie. path=/ il face vizibil pe tot site-ul.
 * @param {string} nume
 * @param {string} valoare
 * @param {number} durata In milisecunde
 */
function setCookie(nume, valoare, durata) {
	let expirare = new Date(Date.now() + durata);
	document.cookie = nume + "=" + encodeURIComponent(valoare) + "; expires=" + expirare.toUTCString() + "; path=/";
}

/**
 * Cauta un cookie. document.cookie arata asa: "a=10; b=ceva"
 * @param {string} nume
 * @returns {string} Valoarea sau null
 */
function getCookie(nume) {
	for (let pereche of document.cookie.split("; "))
		if (pereche.startsWith(nume + "="))
			return decodeURIComponent(pereche.substring(nume.length + 1));
	return null;
}

/**
 * Sterge un cookie, dandu-i o data de expirare din trecut.
 * @param {string} nume
 */
function deleteCookie(nume) {
	setCookie(nume, "", -1000);
}

/** Sterge toate cookie-urile setate din pagina. */
function deleteAllCookies() {
	for (let pereche of document.cookie.split("; "))
		deleteCookie(pereche.split("=")[0]);
}

window.addEventListener("DOMContentLoaded", function () {
	const banner = document.getElementById("banner");

	if (getCookie("banner_acceptat"))
		banner.classList.add("ascuns");

	document.getElementById("ok-cookies").onclick = function () {
		setCookie("banner_acceptat", "da", DURATA_BANNER);
		banner.classList.add("ascuns");
	};

	// al doilea cookie: ultimul produs vazut, tinut minte 7 zile
	const produs = document.getElementById("produs-unic");
	if (produs)
		setCookie("ultimul_produs", produs.dataset.id + "|" + produs.dataset.nume, 7 * 24 * 60 * 60 * 1000);

	// il afisam pe prima pagina
	const zona = document.getElementById("ultimul-produs");
	const ultimul = getCookie("ultimul_produs");
	if (zona && ultimul) {
		let [id, nume] = ultimul.split("|");
		let link = document.createElement("a");
		link.href = "/produs/" + id;
		link.textContent = nume;
		zona.replaceChildren("Ultimul produs vazut: ", link);
	}
});
