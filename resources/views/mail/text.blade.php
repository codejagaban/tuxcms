{{-- The same email for a program that shows plain text, where nothing is escaped. --}}
{!! $heading !!}

@if(filled($written))
{!! $written !!}

@endif
@foreach($rows as $label => [$text, $link])
{!! $label !!}: {!! $text !!}
@endforeach

@isset($note)
{!! $note !!}

@endisset
Reply to this email to answer {!! $name !!}.
Open it in TuxCMS: {!! $inbox !!}
