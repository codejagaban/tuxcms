<?php

namespace Tests\Feature;

use App\Models\Page;
use App\Models\Setting;
use App\Services\Seo\SchemaGenerator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SchemaAddressTest extends TestCase
{
    use RefreshDatabase;

    private function address(string $typed, string $country = 'GB'): array|string
    {
        Setting::set('contact_address', $typed, 'site');
        Setting::set('address_country', $country, 'site');

        $graph = app(SchemaGenerator::class)->forPage(Page::factory()->create())['@graph'];

        return $graph[0]['address'];
    }

    public function test_a_country_typed_at_the_end_is_not_read_as_the_postcode(): void
    {
        foreach (['United Kingdom', 'UK', 'U.K.', 'GB', 'England'] as $country) {
            $this->assertSame([
                '@type' => 'PostalAddress',
                'streetAddress' => '42 Friar Gate',
                'addressLocality' => 'Derby',
                'postalCode' => 'DE1 1DA',
                'addressCountry' => 'GB',
            ], $this->address("42 Friar Gate, Derby, DE1 1DA, {$country}"), $country);
        }
    }

    public function test_an_address_without_a_country_keeps_its_street_lines(): void
    {
        $address = $this->address('Unit 4, 33 Castleward Boulevard, Derby, DE1 2EY');

        $this->assertSame('Unit 4, 33 Castleward Boulevard', $address['streetAddress']);
        $this->assertSame('Derby', $address['addressLocality']);
        $this->assertSame('DE1 2EY', $address['postalCode']);
    }
}
