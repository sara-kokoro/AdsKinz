from app.core.ad_links import rewrite_links


def test_links_are_replaced():
    seen: list[str] = []

    def short(url):
        seen.append(url)
        return "https://tr.adskinz.me/+x"

    out = rewrite_links(
        'Rejoins https://t.me/MagiStream. <a href="https://a.com/?q=1&amp;b=2">ici</a> '
        "et t.me/x <code>https://no.com</code>",
        short,
    )
    assert seen == ["https://t.me/MagiStream", "https://a.com/?q=1&b=2", "https://t.me/x"]
    assert "Rejoins https://tr.adskinz.me/+x." in out
    assert 'href="https://tr.adskinz.me/+x">ici' in out
    assert "<code>https://no.com</code>" in out
