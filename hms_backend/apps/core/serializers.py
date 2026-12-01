from rest_framework import serializers


class HealthStatusSerializer(serializers.Serializer):
    status = serializers.CharField()
    hospital = serializers.CharField()
    hospital_code = serializers.CharField()
    currency = serializers.CharField()
    timezone = serializers.CharField()
    server_time = serializers.CharField()
    services = serializers.DictField(child=serializers.CharField())

