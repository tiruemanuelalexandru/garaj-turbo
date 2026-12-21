window.addEventListener("load", function () {
	const produse = Array.from(document.getElementsByClassName("produs")); // in ordinea initiala
	const grid = document.getElementById("grid-produse");

	const inpNume = document.getElementById("inp-nume");
	const inpGreutate = document.getElementById("inp-greutate");
	const inpCuloare = document.getElementById("inp-culoare");
	const inpMontaj = document.getElementById("inp-montaj");
	const inpDescriere = document.getElementById("inp-descriere");
	const inpMaterial = document.getElementById("inp-material");
	const inpPret = document.getElementById("inp-pret");

	// valoarea unei caracteristici dintr-un articol: valoare(prod, "pret") citeste elementul .val-pret
	function valoare(prod, caracteristica) {
		return prod.querySelector(".val-" + caracteristica).textContent.trim();
	}

	// litere mici si fara diacritice: "Oțel" -> "otel" (bonus)
	function simplifica(text) {
		return text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
	}

	// ==================== validare ====================

	// marcheaza inputul ca gresit sau corect si intoarce true daca e corect
	function marcheaza(input, corect) {
		input.classList.toggle("is-invalid", !corect);
		return corect;
	}

	// textarea: fiecare cuvant incepe cu + sau - si mai are macar un caracter
	function descriereCorecta() {
		let cuvinte = inpDescriere.value.trim().split(/\s+/).filter(c => c != "");
		return marcheaza(inpDescriere, cuvinte.every(c => /^[+-][^+-]+$/.test(c)));
	}

	function inputuriCorecte() {
		let culori = Array.from(document.querySelectorAll("#lista-culori option")).map(opt => simplifica(opt.value));
		let culoare = simplifica(inpCuloare.value);

		let rezultate = [
			marcheaza(inpNume, /^[\p{L}\d -]*$/u.test(inpNume.value)), // litere, cifre, spatii, cratima
			marcheaza(inpCuloare, culoare == "" || culori.includes(culoare)),
			marcheaza(inpPret, inpPret.selectedOptions.length > 0),
			descriereCorecta()
		];
		return !rezultate.includes(false);
	}

	// eroarea din textarea dispare singura cand textul devine corect
	inpDescriere.addEventListener("input", function () {
		if (inpDescriere.classList.contains("is-invalid"))
			descriereCorecta();
	});

	// ==================== filtrare ====================

	function filtreaza() {
		let nume = simplifica(inpNume.value);
		let greutateMax = parseFloat(inpGreutate.value);
		let culoare = simplifica(inpCuloare.value);
		let utilizare = document.querySelector("input[name='gr-utilizare']:checked").value;
		let intervale = Array.from(inpPret.selectedOptions).map(opt => opt.value.split(":").map(Number)); // "250:500" -> [250, 500]

		let cuvinte = simplifica(inpDescriere.value).split(/\s+/);
		let cuPlus = cuvinte.filter(c => c.startsWith("+")).map(c => c.substring(1));
		let cuMinus = cuvinte.filter(c => c.startsWith("-")).map(c => c.substring(1));

		for (let prod of produse) {
			let descriere = simplifica(valoare(prod, "descriere"));
			let pret = parseFloat(valoare(prod, "pret"));
			let materiale = valoare(prod, "materiale").split(",").map(m => m.trim());

			let conditii = [
				simplifica(valoare(prod, "nume")).includes(nume),
				parseFloat(valoare(prod, "greutate")) <= greutateMax,
				culoare == "" || simplifica(valoare(prod, "culoare")) == culoare,
				utilizare == "toate" || valoare(prod, "utilizare") == utilizare,
				!inpMontaj.checked || valoare(prod, "montaj") == "da",
				cuPlus.length == 0 || cuPlus.some(c => descriere.includes(c)),
				!cuMinus.some(c => descriere.includes(c)),
				inpMaterial.value == "oricare" || materiale.includes(inpMaterial.value),
				intervale.some(([min, max]) => min <= pret && pret < max)
			];
			prod.style.display = conditii.includes(false) ? "none" : "";
		}
		afiseazaNumar();
	}

	function produseAfisate() {
		return produse.filter(prod => prod.style.display != "none");
	}

	// numarul de produse si mesajul pentru cazul in care nu e niciunul (bonus)
	function afiseazaNumar() {
		let nr = produseAfisate().length;
		document.getElementById("nr-produse").textContent = nr;
		document.getElementById("fara-produse").style.display = nr == 0 ? "block" : "none";
	}

	document.getElementById("filtrare").onclick = function () {
		if (inputuriCorecte())
			filtreaza();
	};

	// valoarea aleasa in range se vede langa el
	inpGreutate.oninput = function () {
		document.getElementById("val-range").textContent = "(" + inpGreutate.value + ")";
	};

	// ==================== sortare ====================

	// semn: 1 = crescator, -1 = descrescator; intai dupa pret, la preturi egale dupa culoare
	function sorteaza(semn) {
		let sortate = [...produse].sort(function (a, b) {
			let diferenta = parseFloat(valoare(a, "pret")) - parseFloat(valoare(b, "pret"));
			if (diferenta == 0)
				diferenta = valoare(a, "culoare").localeCompare(valoare(b, "culoare"), "ro");
			return semn * diferenta;
		});
		grid.append(...sortate); // elementele exista deja in pagina, deci append doar le muta
	}

	document.getElementById("sort-cresc").onclick = function () {
		if (inputuriCorecte())
			sorteaza(1);
	};
	document.getElementById("sort-descresc").onclick = function () {
		if (inputuriCorecte())
			sorteaza(-1);
	};

	// ==================== calculare ====================

	document.getElementById("calculare").onclick = function () {
		if (!inputuriCorecte())
			return;
		let preturi = produseAfisate().map(prod => parseFloat(valoare(prod, "pret")));
		let suma = preturi.reduce((total, pret) => total + pret, 0);

		let div = document.createElement("div");
		div.id = "rezultat-calcul";
		div.textContent = "Suma preturilor pentru cele " + preturi.length + " produse afisate: " + suma.toFixed(2) + " lei";
		document.body.append(div);
		setTimeout(() => div.remove(), 2000);
	};

	// ==================== resetare ====================

	document.getElementById("resetare").onclick = function () {
		if (!confirm("Sigur vrei sa resetezi filtrele si sortarea?"))
			return;

		inpNume.value = "";
		inpGreutate.value = inpGreutate.max;
		inpGreutate.oninput();
		inpCuloare.value = "";
		document.getElementById("utilizare-toate").checked = true;
		inpMontaj.checked = false;
		inpDescriere.value = "";
		inpMaterial.value = "oricare";
		for (let opt of inpPret.options)
			opt.selected = true;

		inputuriCorecte(); // sterge marcajele de eroare
		grid.append(...produse); // ordinea initiala
		filtreaza();
	};

	// browserul poate pastra valorile vechi dupa refresh, deci filtram o data si la incarcare
	inpGreutate.oninput();
	if (inputuriCorecte())
		filtreaza();
});
