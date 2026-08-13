import tempfile

_BaseTempDir = tempfile.TemporaryDirectory


class _TolerantTempDir(_BaseTempDir):
    def __init__(self, *args, **kwargs):
        kwargs.setdefault("ignore_cleanup_errors", True)
        super().__init__(*args, **kwargs)


tempfile.TemporaryDirectory = _TolerantTempDir
