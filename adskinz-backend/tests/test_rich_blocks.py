from app.core.rich_blocks import BlockError, render_blocks


def test_render_and_safety():
    out = render_blocks(
        [
            {"type": "paragraph", "text": '<b>A <script>x</script> <a href="https://a.com">l</a>'},
            {"type": "buttons", "buttons": [{"label": "Go", "color": "red", "url": "https://b.com"}]},
            {"type": "image", "url": "https://c.com/i.png", "caption": "c"},
        ],
        link=lambda url: "https://tr/x",
    )
    assert "<script" not in out and "</a></b></p>" in out
    assert 'style="danger" url="https://tr/x"' in out and 'src="https://c.com/i.png"' in out
    for bad in (
        [{"type": "paragraph", "text": "x" * 4501}],
        [{"type": "image", "url": "javascript:alert(1)"}],
        [{"type": "nope"}],
    ):
        try:
            render_blocks(bad)
        except BlockError:
            continue
        raise AssertionError(bad)
