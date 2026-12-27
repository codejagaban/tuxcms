{{--
    The frame of every form email. Mail programs ignore style sheets and modern
    layout, so it is a table with its styles written on each element.
    $rows is label => [text, link or null].
--}}
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>{{ $heading }}</title>
</head>
<body style="margin:0;padding:0;background:#e9eef0;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;">{{ \Illuminate\Support\Str::limit(preg_replace('/\s+/', ' ', $preview), 120) }}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef0;">
<tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#14262b;text-align:left;">
        <tr><td style="padding:0 28px 16px;font-size:15px;line-height:22px;font-weight:600;color:#3f555c;">{{ \App\Support\Site::name() }}</td></tr>
        <tr><td style="background:#ffffff;border-radius:12px;padding:32px 28px;">
            <h1 style="margin:0 0 24px;font-size:24px;line-height:31px;font-weight:700;color:#14262b;word-break:break-word;">{{ $heading }}</h1>

            @if(filled($written))
                @isset($writtenLabel)<p style="margin:0 0 6px;font-size:14px;line-height:20px;color:#5a6f76;">{{ $writtenLabel }}</p>@endisset
                <div style="margin:0 0 24px;padding:16px 18px;background:#f1f5f6;border-radius:8px;font-size:16px;line-height:25px;color:#14262b;word-break:break-word;">{!! nl2br(e($written)) !!}</div>
            @endif

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                @foreach($rows as $label => [$text, $link])
                    <tr>
                        <td width="136" valign="top" style="padding:6px 16px 6px 0;font-size:14px;line-height:23px;color:#5a6f76;">{{ $label }}</td>
                        <td valign="top" style="padding:6px 0;font-size:16px;line-height:23px;color:#14262b;word-break:break-word;">@if($link)<a href="{{ $link }}" style="color:#0b5c74;text-decoration:underline;">{{ $text }}</a>@else{{ $text }}@endif</td>
                    </tr>
                @endforeach
            </table>

            @isset($note)<p style="margin:20px 0 0;font-size:15px;line-height:23px;color:#14262b;">{{ $note }}</p>@endisset

            <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
                <tr><td style="background:#14262b;border-radius:8px;"><a href="{{ $reply }}" style="display:inline-block;padding:13px 22px;font-size:16px;line-height:22px;font-weight:600;color:#ffffff;text-decoration:none;">Reply to {{ $name }}</a></td></tr>
            </table>
        </td></tr>
        <tr><td style="padding:18px 28px 0;font-size:13px;line-height:20px;color:#4d6168;">Sent from a form on your website. <a href="{{ $inbox }}" style="color:#4d6168;text-decoration:underline;">Open it in TuxCMS</a></td></tr>
    </table>
</td></tr>
</table>
</body>
</html>
