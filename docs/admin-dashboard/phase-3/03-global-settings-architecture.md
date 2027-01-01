# Global settings architecture

`admin/src/site.js` is the typed registry. Values are public, validated on the server, stored as one record, versioned in `admin_site_versions`, audited with before and after. Empty means unchanged. Public responses are cached about 60 seconds.
