window.addEventListener("load", function () {
	const carusel = document.getElementById("carusel-produse");

	// cere de la server alte 5 produse, diferite de cele afisate acum, si le pune in carusel
	async function incarcaProduse() {
		let iduri = Array.from(carusel.querySelectorAll(".carousel-item")).map(item => item.dataset.id);
		try {
			let raspuns = await fetch("/carusel?fara=" + iduri.join(","));
			if (raspuns.ok) {
				let continut = await raspuns.text();
				// oprim caruselul vechi si pornim unul nou, ca Bootstrap sa vada noii indicatori
				bootstrap.Carousel.getOrCreateInstance(carusel).dispose();
				carusel.innerHTML = continut;
				new bootstrap.Carousel(carusel);
			}
		} catch (eroare) { // serverul nu raspunde: raman produsele vechi
			console.error(eroare);
		}
	}

	if (carusel)
		setInterval(incarcaProduse, 15000);
});
