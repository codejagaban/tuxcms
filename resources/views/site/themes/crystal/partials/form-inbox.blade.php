{{-- Where a contact form sends: the CMS's own inbox, or Web3Forms if it is
     switched on in Settings. contact-form.js reads which from the fields. --}}
@php $web3formsKey = \App\Support\Site::web3formsKey(); @endphp
@if ($web3formsKey)
<input type="hidden" name="access_key" value="{{ $web3formsKey }}" />
<input type="hidden" name="subject" value="-- New Service Request Form --" />
<input type="checkbox" name="botcheck" class="d-none" tabindex="-1" autocomplete="off" aria-hidden="true" />
@else
<input type="hidden" name="type" value="contact" />
<input type="hidden" name="form_token" value="" />
{{-- Honeypot: people never see it, bots fill it in. --}}
<input type="text" name="website" class="d-none" tabindex="-1" autocomplete="off" aria-hidden="true" />
@endif
