const express = require("express");
const path = require("path");
const fs = require("fs");
const sass = require("sass");
const sharp = require("sharp");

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


// ==================== erori ====================

const caleErori = path.join(__dirname, "resurse", "json", "erori.json");

// verifica fisierul cu erori si afiseaza ce lipseste (bonus)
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

// citeste erorile din JSON si le salveaza in obGlobal
function initErori() {
	obGlobal.obErori = JSON.parse(fs.readFileSync(caleErori, "utf-8"));
	let caleBaza = obGlobal.obErori.cale_baza;

	// path.posix pune mereu "/", asa cum trebuie intr-un URL (pe Windows path.join pune "\")
	for (let eroare of [obGlobal.obErori.eroare_default, ...obGlobal.obErori.info_erori])
		eroare.imagine = path.posix.join(caleBaza, eroare.imagine);
}

// afiseaza pagina de eroare; titlul, textul si imaginea date ca argumente au prioritate fata de JSON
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

// verifica fisierul cu imagini (bonus)
function verificaImagini(ob) {
	let folder = path.join(__dirname, ob.cale_galerie);
	if (!fs.existsSync(folder))
		return console.error("galerie.json: folderul din cale_galerie nu exista: " + folder);

	for (let imag of ob.imagini)
		if (!fs.existsSync(path.join(folder, imag.cale_fisier)))
			console.error("galerie.json: lipseste imaginea " + imag.cale_fisier + " (titlu: " + imag.titlu + ")");
}

// citeste JSON-ul si calculeaza adresele celor 3 dimensiuni ale fiecarei imagini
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

// genereaza cu sharp variantele mediu si mic, daca nu exista deja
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

// datele galeriei statice: doar imaginile lunii curente, cel mult 12
async function dateGalerieStatica() {
	let data = new Date(); // la prezentare: new Date("2026-07-15") arata luna iulie
	let luna = data.toLocaleDateString("ro-RO", { month: "long" });
	let imagini = obGlobal.obImagini.imagini.filter(imag => imag.luni.includes(luna)).slice(0, 12);
	await genereazaImaginiMici(imagini);
	return { luna: luna, imagini: imagini };
}


// ==================== compilare SCSS ====================

// copiaza in backup css-ul vechi; numele primeste si momentul salvarii (bonus)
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

// caile relative pornesc din folderScss, respectiv folderCss; fara caleCss se pastreaza numele fisierului scss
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
		silenceDeprecations: ["import"]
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

app.use("/bootstrap", express.static(path.join(__dirname, "node_modules", "bootstrap", "dist")));

app.get(["/", "/index", "/home"], async function (req, res) {
	let galerie = await dateGalerieStatica();
	res.render("pagini/index", { ip: req.ip, luna: galerie.luna, imagini: galerie.imagini });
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

// ruta generala: /despre randeaza views/pagini/despre.ejs; trebuie sa fie ultimul app.get
app.get("/*pagina", function (req, res) {
	if (path.extname(req.path) == ".ejs")
		return afisareEroare(res, 400);

	if (req.path.startsWith("/resurse") && path.extname(req.path) == "")
		return afisareEroare(res, 403);

	// paginile noastre se cer fara extensie, deci un fisier cerut aici nu exista;
	// sablonul de eroare nu se poate cere direct, pentru ca are nevoie de date
	if (path.extname(req.path) != "" || req.path == "/eroare")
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

app.listen(8080);
console.log("Serverul a pornit: http://localhost:8080");
