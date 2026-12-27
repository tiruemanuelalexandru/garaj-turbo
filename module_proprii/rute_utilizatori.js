const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const session = require("express-session");
const { formidable } = require("formidable");
const sharp = require("sharp");
const AccesBD = require("./accesbd.js");
const Drepturi = require("./drepturi.js");
const Utilizator = require("./utilizator.js");

const folderProiect = path.join(__dirname, "..");
const bd = AccesBD.getInstanta();

/**
 * Citeste un formular care poate contine si un fisier (enctype multipart/form-data).
 * @param {express.Request} req
 * @returns {Promise<{date: Object, fisier: string}>} date = valorile inputurilor; fisier = calea fisierului primit sau null
 */
async function citesteFormular(req) {
	let formular = formidable({
		uploadDir: path.join(folderProiect, "temp"),
		maxFileSize: 5 * 1024 * 1024,
		allowEmptyFiles: true, // inputul de tip fisier poate ramane gol
		minFileSize: 0
	});
	let [campuri, fisiere] = await formular.parse(req);

	// formidable da fiecare valoare ca vector, pentru ca pot exista mai multe inputuri cu acelasi name
	let date = {};
	for (let nume in campuri)
		date[nume] = campuri[nume][0].trim();

	let primit = fisiere.imagine ? fisiere.imagine[0] : null;
	if (primit && primit.size == 0) {
		fs.unlinkSync(primit.filepath);
		primit = null;
	}
	return { date: date, fisier: primit ? primit.filepath : null };
}

/**
 * Muta o imagine primita in locul ei, redimensionata. Daca fisierul nu e imagine, sharp arunca o eroare.
 * @param {string} fisier Calea fisierului primit
 * @param {string} destinatie Calea finala, cu extensia dorita
 * @param {number} latime
 * @param {number} inaltime
 * @returns {Promise<void>}
 */
async function salveazaImagine(fisier, destinatie, latime, inaltime) {
	let continut;
	try {
		let format = path.extname(destinatie).substring(1); // "png" sau "jpg"
		continut = await sharp(fisier).rotate().resize(latime, inaltime).toFormat(format).toBuffer();
	} catch (eroare) {
		throw new Error("Fisierul ales nu este o imagine.");
	} finally {
		fs.unlinkSync(fisier); // fisierul din temp nu mai e necesar
	}
	fs.mkdirSync(path.dirname(destinatie), { recursive: true });
	fs.writeFileSync(destinatie, continut);
}

/**
 * Salveaza poza unui utilizator in fisiere_uploadate/username/poza.png (suprascrie poza veche).
 * @param {string} username
 * @param {string} fisier
 * @returns {Promise<string>} Adresa pozei, pentru tabel
 */
async function salveazaPoza(username, fisier) {
	await salveazaImagine(fisier, path.join(folderProiect, "fisiere_uploadate", username, "poza.png"), 300, 300);
	return "/fisiere_uploadate/" + username + "/poza.png";
}

/**
 * Sterge folderul cu poza unui utilizator.
 * @param {string} username
 */
function stergePoza(username) {
	fs.rmSync(path.join(folderProiect, "fisiere_uploadate", username), { recursive: true, force: true });
}

/**
 * Sterge imaginea unui produs, dar numai daca a fost incarcata din pagina de administrare (produs_...).
 * @param {string} imagine Numele fisierului
 */
function stergeImagineProdus(imagine) {
	if (/^produs_\d+\.jpg$/.test(imagine))
		fs.rmSync(path.join(folderProiect, "resurse", "imagini", "produse", imagine), { force: true });
}

/**
 * Genereaza un sir aleator.
 * @param {string} caractere Caracterele din care se alege
 * @param {number} lungime
 * @returns {string}
 */
function sirAleator(caractere, lungime) {
	let sir = "";
	for (let i = 0; i < lungime; i++)
		sir += caractere[crypto.randomInt(caractere.length)];
	return sir;
}

/**
 * Scrie un text in ordine inversa.
 * @param {string} text
 * @returns {string}
 */
function inverseaza(text) {
	return text.split("").reverse().join("");
}

/**
 * Adauga pe server tot ce tine de conturi: sesiune, login, inregistrare, profil, administrare.
 * @param {express.Express} app
 * @param {Function} afisareEroare Functia din index.js
 */
function adaugaRuteUtilizatori(app, afisareEroare) {

	// ==================== sesiune ====================

	app.use("/fisiere_uploadate", express.static(path.join(folderProiect, "fisiere_uploadate")));
	app.use(express.urlencoded({ extended: false })); // pune datele formularelor simple in req.body

	// sesiunea sta pe server; clientul are doar un cookie cu identificatorul ei
	app.use(session({
		secret: crypto.randomBytes(32).toString("hex"), // alt secret la fiecare pornire a serverului
		resave: false,
		saveUninitialized: false,
		cookie: { sameSite: "lax" }
	}));

	// la fiecare cerere luam utilizatorul din tabel, ca o blocare sa aiba efect imediat
	app.use(async function (req, res, next) {
		if (req.path == "/carusel") // cerere din JavaScript, nu o pagina; altfel ar consuma mesajul de mai jos
			return next();

		try {
			if (req.session.idUtilizator) {
				let [utilizator] = await Utilizator.cautaAsync({ id: req.session.idUtilizator, blocat: false });
				if (utilizator) {
					req.utilizator = utilizator;
					res.locals.utilizator = utilizator;
					res.locals.poateVedeaUtilizatori = utilizator.areDreptul(Drepturi.vizualizareUtilizatori);
					res.locals.poateAdministra = utilizator.areDreptul(Drepturi.modificareProduse);
				} else
					delete req.session.idUtilizator;
			}

			// mesajul pus in sesiune inainte de redirectionare se afiseaza o singura data
			if (req.session.mesaj) {
				res.locals.mesaj = req.session.mesaj;
				delete req.session.mesaj;
			}

			if (req.method == "GET" && req.path != "/favicon.ico")
				await bd.insert({
					tabel: "accesari",
					campuri: ["ip", "id_utilizator", "pagina"],
					valori: [req.ip, req.utilizator ? req.utilizator.id : null, req.path]
				});
		} catch (eroare) { // paginile simple merg si daca baza de date e oprita
			console.error("Sesiune: " + eroare.message);
		}
		next();
	});

	/** Sterge accesarile mai vechi de o zi. */
	function stergeAccesariVechi() {
		bd.delete({ tabel: "accesari", conditii: ["data_accesare < now() - interval '1 day'"] })
			.catch(eroare => console.error("Accesari: " + eroare.message));
	}
	stergeAccesariVechi();
	setInterval(stergeAccesariVechi, 60 * 60 * 1000); // la fiecare ora

	/**
	 * Trimite utilizatorul pe alta pagina, unde va vedea un mesaj.
	 * @param {express.Request} req
	 * @param {express.Response} res
	 * @param {string} adresa
	 * @param {string} mesaj
	 */
	function redirectCuMesaj(req, res, adresa, mesaj) {
		req.session.mesaj = mesaj;
		res.redirect(adresa);
	}

	/**
	 * Creeaza un middleware care lasa mai departe doar utilizatorii cu dreptul cerut.
	 * @param {Symbol} drept
	 * @returns {Function}
	 */
	function necesitaDreptul(drept) {
		return function (req, res, next) {
			if (req.utilizator && req.utilizator.areDreptul(drept))
				next();
			else
				afisareEroare(res, 403, null, "Nu ai dreptul sa intri aici. Poate trebuie sa te loghezi.");
		};
	}

	// ==================== inregistrare ====================

	app.get("/inregistrare", function (req, res) {
		res.render("pagini/inregistrare", { date: {}, erori: [] });
	});

	app.post("/inregistrare", async function (req, res) {
		let date = {};
		try {
			let formular = await citesteFormular(req);
			date = formular.date;

			let erori = [];
			for (let camp of ["nume", "prenume", "username", "parola", "reparola", "email"])
				if (!date[camp])
					erori.push("Campul " + camp + " este obligatoriu.");

			let utilizator = new Utilizator({
				username: date.username, nume: date.nume, prenume: date.prenume, email: date.email,
				data_nasterii: date.data_nasterii || null, culoare_chat: date.culoare_chat || undefined
			});
			if (erori.length == 0) {
				erori = utilizator.verificaDate();
				if (!Utilizator.verificaParola(date.parola))
					erori.push("Parola trebuie sa aiba minim 8 caractere si cel putin o cifra.");
				if (await Utilizator.getUtilizDupaUsernameAsync(date.username))
					erori.push("Username-ul exista deja. Alege altul.");
			}
			if (erori.length > 0) {
				if (formular.fisier)
					fs.unlinkSync(formular.fisier);
				return res.render("pagini/inregistrare", { date: date, erori: erori });
			}

			utilizator.seteazaParola(date.parola);
			utilizator.token1 = sirAleator("0123456789", 10);
			utilizator.token2 = utilizator.nume + "-" + sirAleator("ABCDEFGHIJKLMNOP", 70);
			if (formular.fisier)
				utilizator.imagine = await salveazaPoza(utilizator.username, formular.fisier);
			await utilizator.salvareUtilizator();

			let link = "http://" + Utilizator.numeDomeniu + "/confirmare_inreg/" + utilizator.token1 + "/"
				+ inverseaza(utilizator.username) + "/" + encodeURIComponent(utilizator.token2);
			try {
				await utilizator.trimiteMail("Bună, " + utilizator.username,
					"Bine ai venit în comunitatea Garaj Turbo. Confirmă contul aici: " + link,
					"<p><span style='font-size: 2em; background-color: lightblue'>Bine ai venit</span> în comunitatea Garaj Turbo.</p>"
					+ "<p><a href='" + link + "'>Confirmă contul</a></p>");
			} catch (eroare) { // fara mail nu s-ar putea confirma contul, deci nu il pastram
				console.error(eroare.message);
				await utilizator.sterge();
				stergePoza(utilizator.username);
				throw new Error("Nu am putut trimite mailul de confirmare. Incearca din nou mai tarziu.");
			}
			redirectCuMesaj(req, res, "/", "Te-ai inregistrat. Intra pe mail si apasa pe linkul de confirmare.");
		} catch (eroare) {
			console.error("Inregistrare: " + eroare.message);
			res.render("pagini/inregistrare", { date: date, erori: [eroare.message] });
		}
	});

	app.get("/confirmare_inreg/:token1/:username/:token2", async function (req, res) {
		let utilizator = await Utilizator.getUtilizDupaUsernameAsync(inverseaza(req.params.username));
		if (!utilizator || utilizator.token1 != req.params.token1 || utilizator.token2 != req.params.token2)
			return afisareEroare(res, 403, "Link gresit", "Linkul de confirmare nu este corect. Foloseste exact linkul primit pe mail.");

		await utilizator.modifica({ confirmat_mail: true });
		redirectCuMesaj(req, res, "/", "Contul a fost confirmat. Acum te poti loga.");
	});

	// ==================== login, logout ====================

	app.post("/login", function (req, res, next) {
		let parola = String(req.body.parola || "");

		Utilizator.getUtilizDupaUsername(String(req.body.username || ""), { parola: parola }, function (utilizator, obParam, eroare) {
			if (eroare) {
				console.error(eroare.message);
				return afisareEroare(res);
			}
			if (!utilizator || !utilizator.areParola(obParam.parola))
				return redirectCuMesaj(req, res, "/", "Username sau parola gresita.");
			if (!utilizator.confirmat_mail)
				return redirectCuMesaj(req, res, "/", "Nu ti-ai confirmat inca adresa de mail. Apasa pe linkul primit la inregistrare.");
			if (utilizator.blocat)
				return redirectCuMesaj(req, res, "/", "Contul tau este blocat, deci nu te poti loga.");

			// sesiune noua la login, ca un identificator vechi sa nu poata fi refolosit
			req.session.regenerate(function (eroare) {
				if (eroare)
					return next(eroare);
				req.session.idUtilizator = utilizator.id;
				res.redirect("/");
			});
		});
	});

	app.post("/logout", function (req, res) {
		req.session.destroy(() => res.redirect("/"));
	});

	// ==================== profil ====================

	app.get("/profil", necesitaDreptul(Drepturi.modificareProfil), function (req, res) {
		res.render("pagini/profil", { date: req.utilizator, erori: [] });
	});

	app.post("/profil", necesitaDreptul(Drepturi.modificareProfil), async function (req, res) {
		let utilizator = req.utilizator;
		let date = utilizator;
		try {
			let formular = await citesteFormular(req);
			date = formular.date;

			// username-ul se ia din sesiune, nu din formular, deci nu poate fi schimbat
			let dateNoi = {
				nume: date.nume || "", prenume: date.prenume || "", email: date.email || "",
				data_nasterii: date.data_nasterii || null, culoare_chat: date.culoare_chat || "black"
			};
			let erori = new Utilizator({ username: utilizator.username, ...dateNoi }).verificaDate();
			if (!utilizator.areParola(date.parola || ""))
				erori.push("Parola actuala nu este corecta.");
			if (date.parola_noua && !Utilizator.verificaParola(date.parola_noua))
				erori.push("Parola noua trebuie sa aiba minim 8 caractere si cel putin o cifra.");
			if (erori.length > 0) {
				if (formular.fisier)
					fs.unlinkSync(formular.fisier);
				return res.render("pagini/profil", { date: date, erori: erori });
			}

			if (date.parola_noua) {
				utilizator.seteazaParola(date.parola_noua);
				dateNoi.parola = utilizator.parola;
				dateNoi.salt = utilizator.salt;
			}
			if (formular.fisier)
				dateNoi.imagine = await salveazaPoza(utilizator.username, formular.fisier);
			await utilizator.modifica(dateNoi); // schimba si adresa de mail a obiectului, deci mailul pleaca la cea noua

			let text = "Nume: " + utilizator.nume + "; prenume: " + utilizator.prenume + "; e-mail: " + utilizator.email
				+ "; data nașterii: " + (utilizator.data_nasterii || "-") + "; culoare chat: " + utilizator.culoare_chat
				+ "; parola: " + (date.parola_noua ? "schimbată" : "neschimbată") + "; poza: " + (formular.fisier ? "schimbată" : "neschimbată");
			try {
				await utilizator.trimiteMail("Datele contului tău au fost modificate", text, "<p>" + text.replaceAll("; ", "<br>") + "</p>");
			} catch (eroare) { // datele sunt deja salvate
				console.error("Mail profil: " + eroare.message);
			}
			redirectCuMesaj(req, res, "/profil", "Datele au fost modificate.");
		} catch (eroare) {
			console.error("Profil: " + eroare.message);
			res.render("pagini/profil", { date: date, erori: [eroare.message] });
		}
	});

	app.post("/sterge-cont", necesitaDreptul(Drepturi.modificareProfil), async function (req, res) {
		let utilizator = req.utilizator;
		if (!utilizator.areParola(req.body.parola || ""))
			return redirectCuMesaj(req, res, "/profil#stergere-cont", "Parola nu este corecta, deci contul nu a fost sters.");

		await utilizator.sterge();
		stergePoza(utilizator.username);
		try {
			await utilizator.trimiteMail("La revedere", "Contul tău Garaj Turbo a fost șters. La revedere, " + utilizator.prenume + "!",
				"<p>Contul tău Garaj Turbo a fost șters.</p><p>La revedere, " + utilizator.prenume + "!</p>");
		} catch (eroare) { // contul e deja sters
			console.error("Mail stergere: " + eroare.message);
		}
		delete req.session.idUtilizator;
		redirectCuMesaj(req, res, "/", "Contul a fost sters. La revedere!");
	});

	// ==================== pagina Utilizatori ====================

	app.get("/utilizatori", necesitaDreptul(Drepturi.vizualizareUtilizatori), async function (req, res) {
		let lista = await Utilizator.cautaAsync({});
		res.render("pagini/utilizatori", { lista: lista.filter(u => u.id != req.utilizator.id) });
	});

	app.post("/blocare", necesitaDreptul(Drepturi.blocareUtilizatori), async function (req, res) {
		let [utilizator] = /^\d{1,9}$/.test(req.body.id) ? await Utilizator.cautaAsync({ id: req.body.id }) : [];
		if (!utilizator || utilizator.id == req.utilizator.id)
			return afisareEroare(res, 404, "Utilizatorul nu exista");

		await utilizator.modifica({ blocat: !utilizator.blocat });
		if (utilizator.blocat) {
			let mesaj = "N-ai fost cuminte, " + utilizator.prenume + " " + utilizator.nume + ", așa că te-am blocat!";
			try {
				await utilizator.trimiteMail("Contul tău a fost blocat", mesaj, "<p>" + mesaj + "</p>");
			} catch (eroare) {
				console.error("Mail blocare: " + eroare.message);
			}
		}
		redirectCuMesaj(req, res, "/utilizatori", "Utilizatorul " + utilizator.username + (utilizator.blocat ? " a fost blocat." : " a fost deblocat."));
	});

	// ==================== administrarea produselor ====================

	/**
	 * Verifica datele unui produs primite din formular.
	 * @param {Object} date
	 * @param {Object} res.locals Contine listele de categorii si utilizari
	 * @returns {string[]} Mesajele de eroare
	 */
	function verificaProdus(date, liste) {
		let erori = [];
		for (let [camp, maxim] of [["nume", 60], ["descriere", 1000], ["culoare", 30], ["materiale", 200]])
			if (!date[camp] || date[camp].length > maxim)
				erori.push("Campul " + camp + " trebuie sa aiba intre 1 si " + maxim + " de caractere.");
		for (let [camp, maxim] of [["pret", 999999], ["greutate", 9999]])
			if (!(Number(date[camp]) > 0 && Number(date[camp]) <= maxim))
				erori.push("Campul " + camp + " trebuie sa fie un numar intre 0 si " + maxim + ".");
		if (!/^\d{1,3}$/.test(date.garantie_luni))
			erori.push("Garantia trebuie sa fie un numar intreg de luni.");
		if (!/^\d{4}-\d{2}-\d{2}$/.test(date.data_adaugare) || isNaN(new Date(date.data_adaugare)))
			erori.push("Data nu este corecta.");
		if (!liste.categorii.includes(date.categorie) || !liste.utilizari.includes(date.utilizare))
			erori.push("Categoria sau utilizarea nu exista.");
		return erori;
	}

	/**
	 * Afiseaza pagina de administrare: formularul si tabelul cu produse.
	 * @param {express.Response} res
	 * @param {Object} prod Produsul din formular; fara id inseamna produs nou
	 * @param {string[]} erori
	 * @returns {Promise<void>}
	 */
	async function afiseazaAdministrare(res, prod, erori) {
		let rez = await bd.selectAsync({ tabel: "produse", ordine: "id" });
		res.render("pagini/administrare", { produse: rez.rows, prod: prod, erori: erori });
	}

	// listele din baza de date, pentru formular
	app.use("/administrare", necesitaDreptul(Drepturi.modificareProduse), async function (req, res, next) {
		let rez = await bd.selectAsync({ tabel: "unnest(enum_range(null::utilizare_produs)) as valoare" });
		res.locals.utilizari = rez.rows.map(rand => rand.valoare);
		next();
	});

	// /administrare = formular gol; /administrare?id=3 = formularul completat cu produsul 3
	app.get("/administrare", async function (req, res) {
		let prod = {};
		if (req.query.id) {
			let rez = /^\d{1,9}$/.test(req.query.id) ? await bd.selectAsync({ tabel: "produse", conditii: ["id = $1"], parametri: [req.query.id] }) : { rows: [] };
			if (rez.rows.length == 0)
				return afisareEroare(res, 404, "Produsul nu exista");
			prod = rez.rows[0];
			prod.data_adaugare = prod.data_adaugare.toLocaleDateString("sv-SE"); // an-luna-zi, pentru input
		}
		await afiseazaAdministrare(res, prod, []);
	});

	app.post("/administrare", async function (req, res) {
		let date = {};
		try {
			let formular = await citesteFormular(req);
			date = formular.date;
			delete date.imagine; // numele imaginii il alege doar serverul
			date.montaj_inclus = date.montaj_inclus == "da"; // un checkbox nebifat nu e trimis deloc

			let erori = verificaProdus(date, res.locals);
			if (date.id && !/^\d{1,9}$/.test(date.id))
				erori.push("Produsul nu exista.");
			if (!date.id && !formular.fisier)
				erori.push("Un produs nou are nevoie de imagine.");
			if (erori.length > 0) {
				if (formular.fisier)
					fs.unlinkSync(formular.fisier);
				return await afiseazaAdministrare(res, date, erori);
			}

			date.materiale = date.materiale.split(",").map(m => m.trim()).filter(m => m != "").join(", ");
			let campuri = ["nume", "descriere", "categorie", "utilizare", "pret", "greutate", "data_adaugare", "culoare", "materiale", "montaj_inclus", "garantie_luni"];
			if (formular.fisier) {
				date.imagine = "produs_" + Date.now() + ".jpg";
				await salveazaImagine(formular.fisier, path.join(folderProiect, "resurse", "imagini", "produse", date.imagine), 640, 480);
				campuri.push("imagine");
			}

			let obiect = { tabel: "produse", campuri: campuri, valori: campuri.map(camp => date[camp]) };
			if (date.id) {
				let rez = await bd.update({ ...obiect, conditii: ["id = $1"], parametri: [date.id] });
				if (rez.rowCount == 0)
					throw new Error("Produsul nu mai exista.");
			} else
				await bd.insert(obiect);
			redirectCuMesaj(req, res, "/administrare", "Produsul " + date.nume + (date.id ? " a fost modificat." : " a fost adaugat."));
		} catch (eroare) {
			console.error("Administrare: " + eroare.message);
			stergeImagineProdus(date.imagine); // produsul nu s-a salvat, deci nici imaginea nu mai e folosita
			// 23505 e codul PostgreSQL pentru o valoare care trebuia sa fie unica
			await afiseazaAdministrare(res, date, [eroare.code == "23505" ? "Exista deja un produs cu acest nume." : eroare.message]);
		}
	});

	app.post("/administrare/stergere", necesitaDreptul(Drepturi.stergereProduse), async function (req, res) {
		let obiect = { tabel: "produse", conditii: ["id = $1"], parametri: [req.body.id] };
		let rez = /^\d{1,9}$/.test(req.body.id) ? await bd.selectAsync(obiect) : { rowCount: 0 };
		if (rez.rowCount == 0)
			return redirectCuMesaj(req, res, "/administrare", "Produsul nu exista.");

		await bd.delete(obiect);
		stergeImagineProdus(rez.rows[0].imagine);
		redirectCuMesaj(req, res, "/administrare", "Produsul a fost sters.");
	});
}

/**
 * Administratorii care au accesat o pagina in ultimele 10 minute, de la cel mai vechi cont la cel mai nou.
 * @returns {Promise<Object[]>} Vector gol daca baza de date nu raspunde
 */
async function adminiOnline() {
	try {
		let rez = await bd.selectAsync({
			tabel: "utilizatori",
			campuri: ["username", "email"],
			conditii: ["rol = 'admin'", "id in (select id_utilizator from accesari where data_accesare > now() - interval '10 minutes')"],
			ordine: "data_inregistrarii"
		});
		return rez.rows;
	} catch (eroare) {
		console.error(eroare.message);
		return [];
	}
}

module.exports = { adaugaRuteUtilizatori, adminiOnline };
