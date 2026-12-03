<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\HeldSpam;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** This site's held spam, for the control panel. Only signed panel requests reach it. */
class FleetSpamController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(HeldSpam::list());
    }

    public function delete(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'enquiries' => ['array', 'max:200'],
            'enquiries.*' => ['integer'],
            'applications' => ['array', 'max:200'],
            'applications.*' => ['integer'],
        ]);

        return response()->json(['deleted' => HeldSpam::delete($validated['enquiries'] ?? [], $validated['applications'] ?? [])]);
    }

    public function deleteAll(): JsonResponse
    {
        return response()->json(['deleted' => HeldSpam::deleteAll()]);
    }

    public function release(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', Rule::in(['enquiry', 'application'])],
            'id' => ['required', 'integer'],
        ]);

        $result = HeldSpam::release($validated['kind'], $validated['id']);

        return response()->json($result['body'], $result['status']);
    }
}
