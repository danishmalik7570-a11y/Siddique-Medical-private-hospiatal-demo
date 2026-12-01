"""
Standard JSON API renderer wrapping every response in the HMS envelope:
{
    "success": bool,
    "message": str,
    "data": any,
    "errors": any
}
"""

from rest_framework.renderers import JSONRenderer


class StandardJSONRenderer(JSONRenderer):
    charset = "utf-8"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        renderer_context = renderer_context or {}
        response = renderer_context.get("response")

        # Allow drf-spectacular OpenAPI schema endpoint to render raw schema
        request = renderer_context.get("request")
        if request and request.path.startswith("/api/schema"):
            return super().render(data, accepted_media_type, renderer_context)

        if response is None:
            return super().render(data, accepted_media_type, renderer_context)

        status_code = response.status_code

        # Handle 204 No Content cleanly
        if status_code == 204:
            envelope = {
                "success": True,
                "message": "Deleted successfully.",
                "data": None,
                "errors": None,
            }
            response.status_code = 200
            return super().render(envelope, accepted_media_type, renderer_context)

        # Avoid double-wrapping if view or exception handler already built envelope
        if isinstance(data, dict) and {"success", "message", "data", "errors"}.issubset(
            data.keys()
        ):
            return super().render(data, accepted_media_type, renderer_context)

        is_success = 200 <= status_code < 400
        if is_success:
            message = "OK"
            if isinstance(data, dict) and "detail" in data and len(data) == 1:
                message = str(data["detail"])
                payload = None
            else:
                payload = data
            envelope = {
                "success": True,
                "message": message,
                "data": payload,
                "errors": None,
            }
        else:
            message = "Request failed."
            if isinstance(data, dict) and "detail" in data:
                message = str(data["detail"])
            envelope = {
                "success": False,
                "message": message,
                "data": None,
                "errors": data,
            }

        return super().render(envelope, accepted_media_type, renderer_context)

