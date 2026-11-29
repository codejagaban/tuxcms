{{-- The inbox keeps what people send, so it asks first. Web3Forms does not. --}}
@unless (\App\Support\Site::web3formsKey())
@php $privacy = collect(\App\Support\Site::legalLinks())->firstWhere('label', 'Privacy'); @endphp
<div class="form-group">
  <div class="form-check">
    <input class="form-check-input" type="checkbox" name="consent" value="1" id="consent" required />
    <label class="form-check-label" for="consent">
      I agree to {{ \App\Support\Site::name() }} using these details to reply to me.@if ($privacy) <a href="{{ $privacy['url'] }}">Privacy</a>@endif
    </label>
  </div>
</div>
@endunless
