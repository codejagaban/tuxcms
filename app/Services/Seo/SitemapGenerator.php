<?php

namespace App\Services\Seo;

use App\Models\JobPost;
use App\Models\Page;
use App\Models\Post;
use App\Support\Site;

class SitemapGenerator
{
    /** Build sitemap.xml for every indexable published page. */
    public function generate(): string
    {
        $pages = Page::published()
            ->with('seo')
            ->orderBy('path')
            ->get()
            ->reject(fn (Page $page) => $page->isNoindex());

        $lines = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ];

        foreach ($pages as $page) {
            $lines[] = '  <url>';
            $lines[] = '    <loc>'.e(Site::urlFor($page)).'</loc>';

            if ($page->updated_at) {
                $lines[] = '    <lastmod>'.$page->updated_at->toAtomString().'</lastmod>';
            }

            $lines[] = '    <changefreq>weekly</changefreq>';
            $lines[] = '    <priority>'.$this->priority($page).'</priority>';
            $lines[] = '  </url>';
        }

        // A page can live at an address the build also writes (a theme's
        // own Careers page at /careers/): it is listed once, as the page.
        $listed = $pages->map(fn (Page $page) => Site::pathFor($page))->flip();

        $jobs = JobPost::published()->orderBy('slug')->get();
        if ($jobs->isNotEmpty()) {
            if (! $listed->has('/careers/')) {
                $lines[] = $this->url('/careers/', $jobs->max('updated_at'));
            }
            foreach ($jobs as $job) {
                $lines[] = $this->url('/careers/'.$job->slug.'/', $job->updated_at);
            }
        }

        $posts = Post::published()->with('tags')->orderByDesc('published_at')->get();
        if ($posts->isNotEmpty()) {
            if (! $listed->has('/blog/')) {
                $lines[] = $this->url('/blog/', $posts->max('updated_at'));
            }
            foreach ($posts as $post) {
                $lines[] = $this->url($post->path(), $post->updated_at);
            }
            $tags = $posts->flatMap(fn (Post $post) => $post->tags->where('type', Post::TAG_TYPE))->unique('id');
            foreach ($tags as $tag) {
                $tagged = $posts->filter(fn (Post $post) => $post->tags->contains('id', $tag->id));
                $lines[] = $this->url('/blog/tag/'.$tag->slug.'/', $tagged->max('updated_at'));
            }
        }

        $lines[] = '</urlset>';

        return implode("\n", $lines)."\n";
    }

    private function url(string $path, $updatedAt): string
    {
        $base = rtrim(Site::url(), '/');
        $lastModified = $updatedAt ? "\n    <lastmod>".e($updatedAt->toAtomString()).'</lastmod>' : '';

        return '  <url>'."\n    <loc>".e($base.$path).'</loc>'.$lastModified."\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>";
    }

    /** Homepage outranks top-level pages, which outrank deeper ones. */
    private function priority(Page $page): string
    {
        if ($page->is_homepage) {
            return '1.0';
        }

        $depth = substr_count(trim($page->getFullPath(), '/'), '/');

        return $depth === 0 ? '0.8' : '0.6';
    }
}
