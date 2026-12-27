const express = require("express");
const path = require("path");
const fs = require("fs");
const sass = require("sass");
const sharp = require("sharp");
const AccesBD = require("./module_proprii/accesbd.js");
const { adaugaRuteUtilizatori, adminiOnline } = require("./module_proprii/rute_utilizatori.js");

const app = express();
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views")); // ca sa mearga si cand pornesc serverul din alt folder

console.log("Folderul fisierului index.js (__dirname):", __dirname);
console.log("Calea fisierului (__filename):", __filename);
console.log("Folderul curent de lucru (process.cwd()):", process.cwd());
// __dirname e mereu folderul lui index.js; process.cwd() e folderul din care am dat comanda,
// deci difera daca pornesc serverul din alt folder: node proiect-garaj-turbo/index.js

// datele incarcate o singura data, la pornirea serverului
const obGlobal = {
	obErori: null,
	obImagini: null,
	categorii: [], // valorile enumerarii din baza de date, pentru meniu
	folderScss: path.join(__dirname, "resurse", "scss"),
	folderCss: path.join(__dirname, "resurse", "css"),
	folderBackup: path.join(__dirname, "backup")
};

// folderele in care aplicatia genereaza fisiere
const vect_foldere = ["temp", "logs", "backup", "fisiere_uploadate"];
for (let folder of vect_foldere) {
	let caleFolder = path.join(__dirname, folder);
	if (!fs.existsSync(caleFolder))
		fs.mkdirSync(caleFolder);
}


// ==================== baza de date ====================

const bd = AccesBD.getInstanta();

/**
 * Citeste valorile unei enumerari din baza de date.
 * @param {string} numeEnum
 * @returns {Promise<string[]>}
 */
async function valoriEnum(numeEnum) {
	let rez = await bd.selectAsync({ tabel: "unnest(enum_range(null::" + numeEnum + ")) as valoare" });
	return rez.rows.map(rand => rand.valoare);
}

valoriEnum("categorie_produs")
	.then(valori => obGlobal.categorii = valori)
	.catch(eroare => console.error("Nu ma pot conecta la baza de date: " + eroare.message));


// ==================== erori ====================

const caleErori = path.join(__dirname, "resurse", "json", "erori.json");

/** Verifica fisierul erori.json si afiseaza in consola ce lipseste sau ce e dublat (bonus). */
function verificaErori() {
	if (!fs.existsSync(caleErori)) {
		console.error("Nu exista fisierul cu erori: " + caleErori + ". Serverul se inchide.");
		process.exit();
	}
	let ob = JSON.parse(fs.readFileSync(caleErori, "utf-8"));

	for (let prop of ["info_erori", "cale_baza", "eroare_default"])
		if (!ob[prop]) {
			console.error("erori.json: lipseste proprietatea " + prop + ". Serverul se inchide.");
			process.exit();
		}

	for (let prop of ["titlu", "text", "imagine"])
		if (!ob.eroare_default[prop])
			console.error("erori.json: eroarea default nu are proprietatea " + prop);

	let folderImagini = path.join(__dirname, ob.cale_baza);
	if (!fs.existsSync(folderImagini))
		console.error("erori.json: folderul din cale_baza nu exista: " + folderImagini);

	for (let eroare of [ob.eroare_default, ...ob.info_erori])
		if (eroare.imagine && !fs.existsSync(path.join(folderImagini, eroare.imagine)))
			console.error("erori.json: lipseste imaginea " + eroare.imagine + " (eroarea: " + eroare.titlu + ")");

	// mai multe erori cu acelasi identificator
	for (let eroare of ob.info_erori) {
		let identice = ob.info_erori.filter(e => e.identificator == eroare.identificator);
		if (identice.length > 1 && identice[0] == eroare) {
			console.error("erori.json: identificatorul " + eroare.identificator + " apare de " + identice.length + " ori:");
			for (let e of identice)
				console.error("   titlu: " + e.titlu + "; text: " + e.text + "; imagine: " + e.imagine + "; status: " + e.status);
		}
	}
}

/** Citeste erorile din JSON si le salveaza in obGlobal.obErori, cu caile imaginilor completate. */
function initErori() {
	obGlobal.obErori = JSON.parse(fs.readFileSync(caleErori, "utf-8"));
	let caleBaza = obGlobal.obErori.cale_baza;

	// path.posix pune mereu "/", asa cum trebuie intr-un URL (pe Windows path.join pune "\")
	for (let eroare of [obGlobal.obErori.eroare_default, ...obGlobal.obErori.info_erori])
		eroare.imagine = path.posix.join(caleBaza, eroare.imagine);
}

/**
 * Afiseaza pagina de eroare. Titlul, textul si imaginea date ca argumente au prioritate fata de cele din JSON.
 * @param {express.Response} res Raspunsul catre client
 * @param {number} [identificator] Codul erorii; daca lipseste, se afiseaza eroarea default
 * @param {string} [titlu]
 * @param {string} [text]
 * @param {string} [imagine]
 */
function afisareEroare(res, identificator, titlu, text, imagine) {
	let eroare = obGlobal.obErori.info_erori.find(e => e.identificator == identificator);

	if (!eroare)
		eroare = obGlobal.obErori.eroare_default;
	else if (eroare.status)
		res.status(identificator);

	res.render("pagini/eroare", {
		titlu: titlu || eroare.titlu,
		text: text || eroare.text,
		imagine: imagine || eroare.imagine
	});
}

verificaErori();
initErori();


// ==================== galerii ====================

/**
 * Verifica daca exista folderul galeriei si toate imaginile din JSON (bonus).
 * @param {Object} ob Obiectul citit din galerie.json
 */
function verificaImagini(ob) {
	let folder = path.join(__dirname, ob.cale_galerie);
	if (!fs.existsSync(folder))
		return console.error("galerie.json: folderul din cale_galerie nu exista: " + folder);

	for (let imag of ob.imagini)
		if (!fs.existsSync(path.join(folder, imag.cale_fisier)))
			console.error("galerie.json: lipseste imaginea " + imag.cale_fisier + " (titlu: " + imag.titlu + ")");
}

/** Citeste galerie.json si calculeaza adresele celor 3 dimensiuni ale fiecarei imagini. */
function initImagini() {
	let ob = JSON.parse(fs.readFileSync(path.join(__dirname, "resurse", "json", "galerie.json"), "utf-8"));
	verificaImagini(ob);

	for (let imag of ob.imagini) {
		let nume = path.parse(imag.cale_fisier).name;
		imag.mare = path.posix.join(ob.cale_galerie, imag.cale_fisier);
		imag.mediu = path.posix.join(ob.cale_galerie, "mediu", nume + ".webp");
		imag.mic = path.posix.join(ob.cale_galerie, "mic", nume + ".webp");
	}
	obGlobal.obImagini = ob;
}
initImagini();

/**
 * Genereaza cu sharp variantele mediu si mic, daca nu exista deja.
 * @param {Object[]} imagini
 * @returns {Promise<void>}
 */
async function genereazaImaginiMici(imagini) {
	for (let imag of imagini)
		for (let [cale, latime] of [[imag.mediu, 380], [imag.mic, 300]]) {
			let caleNoua = path.join(__dirname, cale);
			if (fs.existsSync(caleNoua))
				continue;
			fs.mkdirSync(path.dirname(caleNoua), { recursive: true });
			await sharp(path.join(__dirname, imag.mare)).resize(latime).toFile(caleNoua);
		}
}

/**
 * Pregateste galeria statica: doar imaginile lunii curente, cel mult 12.
 * @returns {Promise<{luna: string, imagini: Object[]}>}
 */
async function dateGalerieStatica() {
	let data = new Date(); // la prezentare: new Date("2026-07-15") arata luna iulie
	let luna = data.toLocaleDateString("ro-RO", { month: "long" });
	let imagini = obGlobal.obImagini.imagini.filter(imag => imag.luni.includes(luna)).slice(0, 12);
	await genereazaImaginiMici(imagini);
	return { luna: luna, imagini: imagini };
}


// ==================== compilare SCSS ====================

/**
 * Copiaza in backup fisierul css vechi; numele primeste si momentul salvarii (bonus).
 * @param {string} caleCss Cale absoluta
 */
function salveazaBackup(caleCss) {
	if (!fs.existsSync(caleCss))
		return;
	let folder = path.join(obGlobal.folderBackup, "resurse", "css");
	let nume = path.parse(caleCss).name + "_" + Date.now() + ".css";
	try {
		fs.mkdirSync(folder, { recursive: true });
		fs.copyFileSync(caleCss, path.join(folder, nume));
	} catch (eroare) {
		console.error("Nu am putut salva backup-ul pentru " + caleCss + ": " + eroare.message);
	}
}

/**
 * Compileaza un fisier scss in css. Caile relative pornesc din folderScss, respectiv folderCss.
 * @param {string} caleScss
 * @param {string} [caleCss] Daca lipseste, se foloseste numele fisierului scss
 */
function compileazaScss(caleScss, caleCss) {
	if (!caleCss)
		caleCss = path.parse(caleScss).name + ".css"; // merge si pentru nume cu puncte: stil.frumos.scss (bonus)

	if (!path.isAbsolute(caleScss))
		caleScss = path.join(obGlobal.folderScss, caleScss);
	if (!path.isAbsolute(caleCss))
		caleCss = path.join(obGlobal.folderCss, caleCss);

	salveazaBackup(caleCss);
	let rezultat = sass.compile(caleScss, {
		quietDeps: true, // fara avertismentele din codul Bootstrap
		silenceDeprecations: ["import", "global-builtin", "color-functions", "if-function"]
	});
	// pastram separatorul simplu si in CSS-ul compilat din Bootstrap
	fs.writeFileSync(caleCss, rezultat.css.replaceAll(String.fromCodePoint(8212), "-"));
}

// la pornire compilam toate fisierele scss
for (let fisier of fs.readdirSync(obGlobal.folderScss))
	if (path.extname(fisier) == ".scss")
		compileazaScss(fisier);

// cat timp merge serverul, compilam fisierul modificat
fs.watch(obGlobal.folderScss, function (eveniment, fisier) {
	if (!fisier || path.extname(fisier) != ".scss" || !fs.existsSync(path.join(obGlobal.folderScss, fisier)))
		return;
	try {
		compileazaScss(fisier);
		console.log("Am compilat " + fisier);
	} catch (eroare) { // o greseala in scss nu trebuie sa opreasca serverul
		console.error("Eroare in " + fisier + ": " + eroare.message);
	}
});


// ==================== cereri ====================

// datele de care are nevoie meniul, pe orice pagina
app.use(function (req, res, next) {
	res.locals.categorii = obGlobal.categorii;
	next();
});

// adrese mult prea lungi: 414 (bonus)
app.use(function (req, res, next) {
	if (req.url.length > 500)
		afisareEroare(res, 414);
	else
		next();
});

app.use("/resurse", express.static(path.join(__dirname, "resurse")));

app.get("/favicon.ico", function (req, res) {
	res.sendFile(path.join(__dirname, "resurse", "ico", "favicon.ico"));
});

app.use("/bootstrap-icons", express.static(path.join(__dirname, "node_modules", "bootstrap-icons", "font")));
app.use("/bootstrap", express.static(path.join(__dirname, "node_modules", "bootstrap", "dist")));

// sesiune, login, inregistrare, profil, administrare
adaugaRuteUtilizatori(app, afisareEroare);

app.get(["/", "/index", "/home"], async function (req, res) {
	let galerie = await dateGalerieStatica();
	res.render("pagini/index", { ip: req.ip, luna: galerie.luna, imagini: galerie.imagini, carusel: await produseAleatoare(), admini: await adminiOnline() });
});

app.get("/galerie-statica", async function (req, res) {
	res.render("pagini/galerie-statica", await dateGalerieStatica());
});

// numar aleator de imagini: 2, 4, 8 sau 16; css-ul se genereaza pentru numarul ales
app.get("/galerie-animata", function (req, res) {
	let nr = 2 ** (1 + Math.floor(Math.random() * 4));
	let imagini = obGlobal.obImagini.imagini.filter((imag, indice) => indice % 2 == 0).slice(0, nr);

	let scss = fs.readFileSync(path.join(obGlobal.folderScss, "galerie-animata.scss"), "utf-8");
	let rezultat = sass.compileString("$nr-imagini: " + nr + ";\n" + scss);
	fs.writeFileSync(path.join(obGlobal.folderCss, "galerie-animata-" + nr + ".css"), rezultat.css);

	res.render("pagini/galerie-animata", { imagini: imagini });
});


// ==================== produse ====================

/**
 * Adauga produsului data in doua forme: dataIso (2018-09-15) si dataText (Sâmbătă, 15-Septembrie-2018).
 * @param {Object} prod Un rand din tabelul produse
 */
function adaugaData(prod) {
	const zile = ["Duminica", "Luni", "Marti", "Miercuri", "Joi", "Vineri", "Sambata"];
	const luni = ["Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie", "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"];
	let d = prod.data_adaugare;
	prod.dataText = zile[d.getDay()] + ", " + d.getDate() + "-" + luni[d.getMonth()] + "-" + d.getFullYear();
	prod.dataIso = d.toLocaleDateString("sv-SE"); // formatul suedez e an-luna-zi
}

/**
 * Intervalele din selectul multiplu de pret; ultimul nu are maxim.
 * @returns {{min: number, max: (number|string), text: string}[]}
 */
function intervalePret() {
	let praguri = [0, 500, 1000, 2500];
	return praguri.map(function (min, i) {
		let max = praguri[i + 1];
		return max ? { min: min, max: max, text: min + " - " + max } : { min: min, max: "Infinity", text: "peste " + min };
	});
}

app.get("/produse", async function (req, res) {
	let categorie = req.query.categorie;
	if (categorie && !obGlobal.categorii.includes(categorie))
		return afisareEroare(res, 404, "Categoria nu exista");

	try {
		// $1 e inlocuit de pg cu valoarea din parametri, deci utilizatorul nu poate strica interogarea (SQL injection)
		let rez = await bd.selectAsync({
			tabel: "produse",
			conditii: categorie ? ["categorie = $1"] : [],
			parametri: categorie ? [categorie] : [],
			ordine: "id"
		});
		let produse = rez.rows;

		for (let prod of produse) {
			adaugaData(prod);
			let dinCategorie = produse.filter(p => p.categorie == prod.categorie).map(p => Number(p.pret));
			prod.celMaiIeftin = Number(prod.pret) == Math.min(...dinCategorie);
		}

		// valorile din filtre vin din datele produselor; Set elimina dublurile
		// (daca nu mai e niciun produs in categorie, folosim 0)
		let greutati = produse.length > 0 ? produse.map(p => Number(p.greutate)) : [0];
		res.render("pagini/produse", {
			produse: produse,
			categorie: categorie,
			greutateMin: Math.min(...greutati),
			greutateMax: Math.max(...greutati),
			culori: [...new Set(produse.map(p => p.culoare))].sort(),
			materiale: [...new Set(produse.flatMap(p => p.materiale.split(", ")))].sort(),
			utilizari: await valoriEnum("utilizare_produs"),
			intervale: intervalePret()
		});
	} catch (eroare) {
		console.error(eroare.message);
		afisareEroare(res);
	}
});

/**
 * Alege produse aleatoare pentru carusel.
 * @param {number[]} [fara] Id-urile produselor care nu trebuie alese
 * @returns {Promise<Object[]>} Cel mult 5 produse; vector gol daca baza de date nu raspunde
 */
async function produseAleatoare(fara = []) {
	try {
		let rez = await bd.selectAsync({ tabel: "produse", conditii: ["id != all($1)"], parametri: [fara], ordine: "random()", limita: 5 });
		return rez.rows;
	} catch (eroare) { // prima pagina trebuie sa mearga si fara baza de date
		console.error(eroare.message);
		return [];
	}
}

// trimite doar continutul caruselului, cerut cu fetch din carusel.js
app.get("/carusel", async function (req, res) {
	let iduri = String(req.query.fara || "").split(",").map(Number).filter(id => Number.isInteger(id) && id > 0 && id < 2 ** 31);
	let produse = await produseAleatoare(iduri);
	if (produse.length == 0)
		return res.sendStatus(404);
	res.render("fragmente/carusel", { carusel: produse });
});

app.get("/produs/:id", async function (req, res) {
	if (!/^\d{1,9}$/.test(req.params.id)) // id-ul trebuie sa fie numar
		return afisareEroare(res, 404, "Produsul nu exista");

	try {
		let rez = await bd.selectAsync({ tabel: "produse", conditii: ["id = $1"], parametri: [req.params.id] });
		if (rez.rowCount == 0)
			return afisareEroare(res, 404, "Produsul nu exista");

		let prod = rez.rows[0];
		adaugaData(prod);

		// similare: din aceeasi categorie, cele mai apropiate ca pret
		let similare = await bd.selectAsync({
			tabel: "produse",
			conditii: ["categorie = $1", "id != $2"],
			parametri: [prod.categorie, prod.id, prod.pret],
			ordine: "abs(pret - $3)",
			limita: 3
		});
		res.render("pagini/produs", { prod: prod, similare: similare.rows });
	} catch (eroare) {
		console.error(eroare.message);
		afisareEroare(res);
	}
});


// ruta generala: /despre randeaza views/pagini/despre.ejs; trebuie sa fie ultimul app.get
app.get("/*pagina", function (req, res) {
	if (path.extname(req.path) == ".ejs")
		return afisareEroare(res, 400);

	if (req.path.startsWith("/resurse") && path.extname(req.path) == "")
		return afisareEroare(res, 403);

	// paginile noastre se cer fara extensie, deci un fisier cerut aici nu exista;
	// sabloanele eroare si produs nu se pot cere direct, pentru ca au nevoie de date
	if (path.extname(req.path) != "" || ["/eroare", "/produs"].includes(req.path))
		return afisareEroare(res, 404);

	res.render("pagini" + req.path, function (eroare, rezultatRandare) {
		if (!eroare)
			res.send(rezultatRandare);
		else if (eroare.message.startsWith("Failed to lookup view"))
			afisareEroare(res, 404);
		else {
			console.error(eroare.message);
			afisareEroare(res);
		}
	});
});

// aici ajung doar cererile care nu sunt de tip GET: 405 (bonus)
app.use(function (req, res) {
	afisareEroare(res, 405);
});

// orice eroare netratata mai sus; Express recunoaste functia dupa cei 4 parametri
app.use(function (eroare, req, res, next) {
	console.error(eroare.message);
	afisareEroare(res);
});

app.listen(8080);
console.log("Serverul a pornit: http://localhost:8080");
