@php use App\Support\Site; $name = Site::name(); $docs = \App\Models\Setting::getString('docs_url'); $signin = \App\Models\Setting::getString('signin_url'); $signup = \App\Models\Setting::getString('signup_url'); @endphp
{{-- Navigation comes from the page tree. Both menus are <details>, so they
     open with no JavaScript on a fully static site. --}}
<header class="bar">
    <div class="wrap bar__in">
        <a href="/" class="bar__name" aria-label="{{ $name }}, front page">
            @if ($logo = Site::logo())
                <img src="{{ $logo }}" alt="{{ $name }}">
            @else
                @include('site.themes.shopfront.partials.wordmark')
            @endif
        </a>

        @if (! empty($navigation))
            <nav class="bar__links" aria-label="Main">
                @foreach ($navigation as $item)
                    @if (empty($item['children']))
                        <a href="{{ $item['url'] }}" @if ($item['active']) aria-current="page" @endif>{{ $item['label'] }}</a>
                    @else
                        <details class="bar__group">
                            <summary @class(['is-here' => $item['active']])>{{ $item['label'] }}@include('site.themes.shopfront.partials.caret')</summary>
                            <div class="bar__drop">
                                <a href="{{ $item['url'] }}">All {{ strtolower($item['label']) }}</a>
                                @foreach ($item['children'] as $child)
                                    <a href="{{ $child['url'] }}" @if ($child['active'] ?? false) aria-current="page" @endif>{{ $child['label'] }}</a>
                                @endforeach
                            </div>
                        </details>
                    @endif
                @endforeach
                @if (filled($docs))
                    <a href="{{ $docs }}">Docs</a>
                @endif
                @if (filled($signin))
                    <a href="{{ $signin }}">Log in</a>
                @endif
                @if (filled($signup))
                    <a href="{{ $signup }}" class="bar__signup">Sign up</a>
                @endif
            </nav>

            <details class="bar__menu">
                <summary>Menu @include('site.themes.shopfront.partials.caret')</summary>
                <nav aria-label="Main">
                    {{-- First, so a long list of pages cannot push them off a phone's screen. --}}
                    @if (filled($signup))
                        <a href="{{ $signup }}">Sign up</a>
                    @endif
                    @if (filled($signin))
                        <a href="{{ $signin }}">Log in</a>
                    @endif
                    @foreach ($navigation as $item)
                        <a href="{{ $item['url'] }}" @if ($item['active']) aria-current="page" @endif>{{ $item['label'] }}</a>
                        @foreach ($item['children'] as $child)
                            <a href="{{ $child['url'] }}" class="is-child" @if ($child['active'] ?? false) aria-current="page" @endif>{{ $child['label'] }}</a>
                        @endforeach
                    @endforeach
                    @if (filled($docs))
                        <a href="{{ $docs }}">Docs</a>
                    @endif
                </nav>
            </details>
        @endif
    </div>
</header>
