/* ---------------------------------------------
 Contact form

 Sends to the CMS's own inbox, where the spam filter checks each message
 before it is emailed on. A form carrying an access_key field goes to
 Web3Forms instead (switched on in the dashboard's Settings).
 --------------------------------------------- */
function isWeb3Forms(form) {
    return !!form.elements.access_key;
}

// Proof the form page was opened, and when. The inbox holds back anything
// sent without it.
(function () {
    var forms = Array.prototype.filter.call(document.querySelectorAll("form.contact-form"), function (form) {
        return !isWeb3Forms(form) && form.elements.form_token;
    });
    if (!forms.length) return;

    fetch("/api/v1/form-token", { headers: { Accept: "application/json" } })
        .then(function (response) { return response.json(); })
        .then(function (json) {
            forms.forEach(function (form) { form.elements.form_token.value = json.token || ""; });
        })
        .catch(function () {});
})();

function handleFormSubmit(e) {
    e.preventDefault();

    var form = e.target;
    var web3forms = isWeb3Forms(form);
    var successMessage = $(form).find("#success-message");
    var errorMessage = $(form).find("#error-message");
    var button = form.querySelector("button");

    var show = function (ok, text) {
        (ok ? successMessage : errorMessage).text(text).removeClass("d-none");
        (ok ? errorMessage : successMessage).addClass("d-none");
    };

    if (button) button.disabled = true;

    fetch(web3forms ? "https://api.web3forms.com/submit" : "/api/v1/enquiries", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form)
    })
        .then(function (response) {
            return response.json().then(function (json) {
                if (web3forms ? json.success : response.ok) {
                    show(true, "Thank you for your message. We will reply to you shortly!");
                    form.reset();
                    return;
                }
                var first = Object.values(json.errors || {}).flat()[0];
                show(false, first || json.message || "Something went wrong! Please try again.");
            });
        })
        .catch(function () {
            show(false, "An error occurred while submitting the form.");
        })
        .finally(function () {
            if (button) button.disabled = false;
        });
}

/* ---------------------------------------------
 Preselect service from the ?service= URL parameter
 (used by the "Book this service" / "Book this style" buttons)
 --------------------------------------------- */
(function () {
    var select = document.getElementById("Service");
    if (!select) return;

    var params = new URLSearchParams(window.location.search);
    var service = params.get("service");
    if (!service) return;

    var matched = false;
    for (var i = 0; i < select.options.length; i++) {
        if (select.options[i].value === service) {
            select.value = service;
            matched = true;
            break;
        }
    }

    if (!matched) return;

    // Scroll to the form after the page (and its loader animation) settles.
    // The native #hash jump happens while the theme's page loader still hides
    // the content, so we re-scroll explicitly.
    var scrollToForm = function () {
        setTimeout(function () {
            var form = document.getElementById("contact_form") || select;
            form.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 400);
    };

    if (document.readyState === "complete") {
        scrollToForm();
    } else {
        window.addEventListener("load", scrollToForm);
    }
})();
