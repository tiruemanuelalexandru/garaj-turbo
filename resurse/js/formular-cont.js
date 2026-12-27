// Verificarile din client pentru inregistrare si profil. Serverul le face si el, pentru ca acest script poate fi ocolit.
window.addEventListener("DOMContentLoaded", function () {
	const formular = document.getElementById("form-cont");
	const lista = document.getElementById("lista-erori");
	const valoare = nume => formular.elements[nume] ? formular.elements[nume].value.trim() : "";

	formular.onsubmit = function () {
		let erori = [];

		for (let input of formular.querySelectorAll("[required]"))
			if (input.value.trim() == "")
				erori.push("Campul " + input.name + " este obligatoriu.");

		if (!/^\p{Lu}\p{Ll}+([ -]\p{Lu}\p{Ll}+)*$/u.test(valoare("nume")) || !/^\p{Lu}\p{Ll}+([ -]\p{Lu}\p{Ll}+)*$/u.test(valoare("prenume")))
			erori.push("Numele si prenumele trebuie sa inceapa cu litera mare si sa aiba doar litere.");

		if (!/^[a-z0-9_]{3,30}$/.test(valoare("username")))
			erori.push("Username-ul trebuie sa aiba 3-30 de litere mici fara diacritice, cifre sau underscore.");

		if (!/^[A-Za-z0-9_-]+@[A-Za-z0-9]+\.[A-Za-z]{2,3}$/.test(valoare("email")))
			erori.push("Adresa de e-mail nu e corecta.");

		// la inregistrare parola noua e "parola"; in profil "parola" e cea actuala, iar cea noua e optionala
		let parolaNoua = formular.elements.parola_noua ? valoare("parola_noua") : valoare("parola");
		if (parolaNoua != "" && (parolaNoua.length < 8 || !/\d/.test(parolaNoua)))
			erori.push("Parola trebuie sa aiba minim 8 caractere si cel putin o cifra.");
		if (parolaNoua != valoare("reparola"))
			erori.push("Cele doua parole nu sunt egale.");

		let mesaje = erori.map(function (eroare) {
			let li = document.createElement("li");
			li.textContent = eroare;
			return li;
		});
		lista.replaceChildren(...mesaje);
		lista.scrollIntoView({ block: "center" });

		return erori.length == 0; // false opreste trimiterea formularului
	};
});
