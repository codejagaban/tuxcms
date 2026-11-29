@php
    use App\Support\Site;

    // The form goes to the CMS's own inbox, unless Web3Forms is switched on
    // in Settings; a key on the section is used before the site-wide one.
    $accessKey = Site::web3formsKey(data_get($d, 'access_key'));
    $ownInbox = blank($accessKey);
    $fields = data_get($d, 'fields', []);
    $formId = 'form-' . $section->id;

    // The inbox has columns for these; anything else is kept as a detail.
    $columns = ['name' => 'name', 'email' => 'email', 'phone' => 'phone', 'message' => 'message', 'organisation' => 'organisation', 'company' => 'organisation'];
    $privacy = collect(Site::legalLinks())->firstWhere('label', 'Privacy');
@endphp
<section class="mx-auto max-w-xl px-6 py-14" @tuxsection($section)>
    @if (filled($section->title))
        <h2 class="mb-6 text-2xl font-bold text-gray-900" @field($section, 'title')>{{ $section->title }}</h2>
    @endif

    @if (count($fields))
        <form id="{{ $formId }}" method="POST"
              action="{{ $ownInbox ? '/api/v1/enquiries' : 'https://api.web3forms.com/submit' }}"
              data-inbox="{{ $ownInbox ? 'own' : 'web3forms' }}"
              class="space-y-4 rounded-xl border border-gray-200 bg-white p-6">
            @if ($ownInbox)
                <input type="hidden" name="type" value="contact">
                <input type="hidden" name="form_token" value="">
                {{-- Honeypot: hidden from people, tempting to bots. --}}
                <input type="text" name="website" class="hidden" style="display:none"
                       tabindex="-1" autocomplete="off" aria-hidden="true">
            @else
                <input type="hidden" name="access_key" value="{{ $accessKey }}">
                <input type="hidden" name="subject" value="{{ data_get($d, 'subject', $page->title . ' enquiry') }}">
                <input type="hidden" name="from_name" value="{{ Site::name() }}">
                <input type="checkbox" name="botcheck" class="hidden" style="display:none"
                       tabindex="-1" autocomplete="off" aria-hidden="true">
            @endif

            @foreach ($fields as $i => $field)
                @php
                    $key = data_get($field, 'name', 'field_' . $i);
                    $id = $formId . '-' . $key;
                    $name = $ownInbox ? ($columns[$key] ?? 'details[' . $key . ']') : $key;
                    $type = data_get($field, 'type', 'text');
                    $required = (bool) data_get($field, 'required');
                    $options = data_get($field, 'options', []);
                @endphp
                <div>
                    <label for="{{ $id }}" class="mb-1 block text-sm font-medium text-gray-700">
                        {{ data_get($field, 'label', $key) }}@if ($required)<span aria-hidden="true"> *</span>@endif
                    </label>

                    @if ($type === 'textarea')
                        <textarea id="{{ $id }}" name="{{ $name }}" rows="4" @required($required)
                            placeholder="{{ data_get($field, 'placeholder') }}"
                            class="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"></textarea>
                    @elseif ($type === 'select')
                        <select id="{{ $id }}" name="{{ $name }}" @required($required)
                            class="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500">
                            <option value="">Please choose…</option>
                            @foreach ($options as $option)
                                <option value="{{ $option }}">{{ $option }}</option>
                            @endforeach
                        </select>
                    @else
                        <input id="{{ $id }}" name="{{ $name }}" type="{{ $type }}" @required($required)
                            placeholder="{{ data_get($field, 'placeholder') }}"
                            class="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500">
                    @endif
                </div>
            @endforeach

            @if ($ownInbox)
                <label class="flex items-start gap-2 text-sm text-gray-600">
                    <input type="checkbox" name="consent" value="1" required class="mt-1">
                    <span>I agree to {{ Site::name() }} using these details to reply to me.@if ($privacy) <a href="{{ $privacy['url'] }}" class="underline">Privacy</a>@endif</span>
                </label>
            @endif

            <button type="submit"
                class="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700" @field($section, 'data.button_label')>
                {{ data_get($d, 'button_label', 'Send message') }}
            </button>

            <p role="status" aria-live="polite" class="text-sm text-gray-600" data-result></p>
        </form>

        {{-- Sent over fetch so the visitor stays on the page. Without JS the
             form still posts as a plain form and comes back to this page. --}}
        <script>
            (function () {
                var form = document.getElementById(@json($formId));
                if (!form) return;
                var own = form.dataset.inbox === 'own';
                var result = form.querySelector('[data-result]');
                var success = @json(data_get($d, 'success_message', 'Thanks. Your message has been sent.'));

                // Back from a plain post: say how it went.
                var sent = new URLSearchParams(window.location.search).get('sent');
                if (own && sent !== null) {
                    result.textContent = sent === '1' ? success : 'Your message did not send. Please check the form and try again.';
                }

                // Proof the form page was opened, and when. The inbox holds
                // back anything sent without it.
                if (own) {
                    fetch('/api/v1/form-token', { headers: { Accept: 'application/json' } })
                        .then(function (response) { return response.json(); })
                        .then(function (json) { form.elements.form_token.value = json.token || ''; })
                        .catch(function () {});
                }

                form.addEventListener('submit', function (event) {
                    event.preventDefault();
                    var button = form.querySelector('button[type=submit]');
                    button.disabled = true;
                    result.textContent = 'Sending…';

                    fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) })
                        .then(function (response) {
                            return response.json().then(function (json) {
                                var ok = own ? response.ok : json.success;
                                if (!ok) {
                                    var first = Object.values(json.errors || {}).flat()[0];
                                    throw new Error(first || json.message || 'Something went wrong. Please try again.');
                                }
                                form.reset();
                                result.textContent = success;
                            });
                        })
                        .catch(function (error) { result.textContent = error.message || 'Network error. Please try again.'; })
                        .finally(function () { button.disabled = false; });
                });
            })();
        </script>
    @endif
</section>
