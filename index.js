const express = require("express");
const path = require("path");
const fs = require("fs");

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
	obErori: null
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

app.get(["/", "/index", "/home"], function (req, res) {
	res.render("pagini/index", { ip: req.ip });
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
