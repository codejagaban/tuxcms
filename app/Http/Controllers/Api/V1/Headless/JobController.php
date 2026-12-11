<?php

namespace App\Http\Controllers\Api\V1\Headless;

use App\Http\Controllers\Controller;
use App\Http\Resources\Headless\JobResource;
use App\Models\JobPost;
use Illuminate\Http\JsonResponse;

/** Open vacancies for a site built elsewhere: published and not yet closed. */
class JobController extends Controller
{
    public function index(): JsonResponse
    {
        $jobs = JobPost::published()->orderByDesc('published_at')->orderByDesc('id')->get();

        return response()->json(['data' => JobResource::collection($jobs)]);
    }

    public function show(string $slug): JsonResponse
    {
        return response()->json(['data' => new JobResource(JobPost::published()->where('slug', $slug)->firstOrFail())]);
    }
}
