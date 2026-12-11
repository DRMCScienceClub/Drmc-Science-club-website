import assert from "node:assert/strict";
import test from "node:test";
import { addressMapLink, parseGoogleMapsLocation } from "../src/lib/content/contact-map";

test("a configured Google Maps search link yields the same location for the embed", () => {
  const map = parseGoogleMapsLocation("https://maps.google.com/?q=Dhaka+Residential+Model+College");
  assert.ok(map?.embed);
  assert.equal(new URL(map.embed).searchParams.get("q"), new URL(map.link).searchParams.get("q"));
});

test("missing and unsafe URLs cannot produce an iframe", () => {
  for (const value of ["", "javascript:alert(1)", "https://google.com.evil.test/maps?q=club", "https://www.google.com/other?q=club", "http://maps.google.com/?q=club"]) {
    assert.equal(parseGoogleMapsLocation(value), null);
  }
  assert.equal(parseGoogleMapsLocation("https://maps.app.goo.gl/abc")?.embed, null);
});

test("an address can supply a safe external link when no embeddable map exists", () => {
  const link = new URL(addressMapLink(["Academic Building 3", "Dhaka Residential Model College"]));
  assert.equal(link.hostname, "www.google.com");
  assert.equal(link.searchParams.get("query"), "Academic Building 3, Dhaka Residential Model College");
});
