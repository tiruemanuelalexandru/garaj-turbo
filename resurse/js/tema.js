// Se incarca in head, inainte de body, ca pagina sa nu apara o clipa in tema gresita.
function aplicaTema(tema) {
	document.documentElement.setAttribute("data-bs-theme", tema);
}

aplicaTema(localStorage.getItem("tema") || "light");

window.addEventListener("DOMContentLoaded", function () {
	const comutator = document.getElementById("ch-tema");
	const icon = document.getElementById("icon-tema");

	// soare pentru light, luna pentru dark
	function actualizeazaIcon() {
		icon.className = comutator.checked ? "fa-solid fa-moon" : "fa-solid fa-sun";
	}

	comutator.checked = localStorage.getItem("tema") == "dark";
	actualizeazaIcon();

	comutator.onchange = function () {
		let tema = comutator.checked ? "dark" : "light";
		localStorage.setItem("tema", tema);
		aplicaTema(tema);
		actualizeazaIcon();
	};
});
