/**
 * Live screen: visitors on the site now, refreshed every few seconds.
 *
 * @package Dealroot
 */
( function () {
	'use strict';

	var root = document.querySelector( '[data-dealroot-live]' );
	var config = window.dealrootLive;

	if ( ! root || ! config || ! window.fetch ) {
		return;
	}

	var text = config.strings;
	var known = null;
	var seenLeads = {};
	var events = [];
	var failures = 0;

	function el( name, className, content ) {
		var node = document.createElement( name );

		if ( className ) {
			node.className = className;
		}
		if ( undefined !== content ) {
			node.textContent = content;
		}

		return node;
	}

	function format( pattern ) {
		var args = Array.prototype.slice.call( arguments, 1 );
		var index = 0;

		return pattern.replace( /%(\d)\$s|%s|%d/g, function ( match, position ) {
			return String( position ? args[ position - 1 ] : args[ index++ ] );
		} );
	}

	function ago( seconds ) {
		return seconds < 60 ? text.justNow : format( text.minutes, Math.floor( seconds / 60 ) );
	}

	function arrival( visitor ) {
		return 'direct' === visitor.channel || ! visitor.channel ? format( text.opened, who( visitor ), visitor.title ) : format( text.arrived, who( visitor ), visitor.way, visitor.title );
	}

	function who( visitor ) {
		return visitor.where ? format( text.from, visitor.where ) : text.someone;
	}

	// What changed since the last update, as lines of the feed.
	function compare( visitors, leads ) {
		var now = {};

		visitors.forEach( function ( visitor ) {
			var before = known && known[ visitor.id ];

			now[ visitor.id ] = visitor;

			// On the first update, how the people already here arrived, at the time they did.
			if ( ! known ) {
				add( 'arrived', arrival( visitor ), '', Date.now() - visitor.since * 1000 );
				if ( visitor.state ) {
					add( visitor.state, format( 'sent' === visitor.state ? text.sent : text.fills, who( visitor ), visitor.form ) );
				}
				return;
			}

			if ( ! before ) {
				add( 'arrived', arrival( visitor ) );
			} else if ( visitor.state !== before.state && 'filling' === visitor.state ) {
				add( 'filling', format( text.fills, who( visitor ), visitor.form ) );
			} else if ( visitor.state !== before.state && 'sent' === visitor.state ) {
				add( 'sent', format( text.sent, who( visitor ), visitor.form ) );
			} else if ( visitor.page !== before.page ) {
				add( 'moved', format( text.moved, who( visitor ), visitor.title ) );
			}

			if ( before && visitor.nudged && ( visitor.nudged !== before.nudged || visitor.nudge !== before.nudge ) ) {
				add( 'clicked' === visitor.nudged ? 'sent' : 'nudge', format( 'clicked' === visitor.nudged ? text.clicked : text.saw, who( visitor ), visitor.nudge ) );
			}
		} );

		if ( known ) {
			Object.keys( known ).forEach( function ( id ) {
				if ( ! now[ id ] ) {
					add( 'left', format( text.left, who( known[ id ] ) ) );
				}
			} );
		}

		leads.slice().reverse().forEach( function ( lead ) {
			if ( ! seenLeads[ lead.id ] ) {
				seenLeads[ lead.id ] = true;
				add( 'lead', format( text.lead, lead.name, lead.form ) + ( lead.place ? ' (' + lead.place + ')' : '' ), lead.url, Date.now() - lead.since * 1000 );
			}
		} );

		known = now;
	}

	function add( kind, line, url, time ) {
		events.unshift( { kind: kind, line: line, url: url || '', time: time || Date.now() } );
		events.sort( function ( a, b ) {
			return b.time - a.time;
		} );
		events = events.slice( 0, 40 );
	}

	function renderFeed() {
		var list = root.querySelector( '[data-live-events]' );

		list.textContent = '';

		if ( ! events.length ) {
			list.appendChild( el( 'li', 'dealroot-live__event is-quiet', text.nothing ) );
			return;
		}

		events.forEach( function ( event, index ) {
			var item = el( 'li', 'dealroot-live__event is-' + event.kind + ( 0 === index && Date.now() - event.time < config.refresh + 2000 ? ' is-new' : '' ) );
			var time = el( 'time', '', ago( Math.round( ( Date.now() - event.time ) / 1000 ) ) );
			var line = el( 'span', 'dealroot-live__line', event.line );

			item.appendChild( el( 'span', 'dealroot-live__marker' ) );
			item.appendChild( line );

			if ( event.url ) {
				var link = el( 'a', '', text.openLead );
				link.href = event.url;
				item.appendChild( link );
			}

			item.appendChild( time );
			list.appendChild( item );
		} );
	}

	function renderList( visitors ) {
		var list = root.querySelector( '[data-live-list]' );
		var empty = root.querySelector( '[data-live-empty]' );

		list.textContent = '';
		empty.hidden = visitors.length > 0;
		empty.textContent = text.nobody;

		visitors.forEach( function ( visitor ) {
			var item = el( 'li', 'dealroot-live__visitor' + ( visitor.state ? ' is-' + visitor.state : '' ) );
			var head = el( 'div', 'dealroot-live__visitor-head' );
			var code = el( 'span', 'dealroot-map__code', visitor.c || '··' );
			var place = el( 'strong', '', visitor.where || text.someone );

			head.appendChild( code );
			head.appendChild( place );
			head.appendChild( el( 'span', 'dealroot-live__since', ago( visitor.since ) ) );
			item.appendChild( head );

			var page = el( 'p', 'dealroot-live__page' );
			if ( 'filling' === visitor.state || 'sent' === visitor.state ) {
				page.appendChild( el( 'span', 'dealroot-live__badge', 'sent' === visitor.state ? config.mapLabels.won : config.mapLabels.leads ) );
				page.appendChild( document.createTextNode( ' ' + visitor.form ) );
			} else {
				page.textContent = visitor.title;
				page.title = visitor.page;
			}
			item.appendChild( page );

			var meta = [ visitor.way, visitor.kind, visitor.browser, format( text.pages, visitor.pages ) ].filter( Boolean );
			item.appendChild( el( 'p', 'dealroot-live__meta' + ( visitor.paid ? ' is-paid' : '' ), meta.join( ', ' ) ) );

			if ( visitor.nudged ) {
				var nudge = el( 'p', 'dealroot-live__nudge is-' + visitor.nudged );
				nudge.appendChild( el( 'span', 'dealroot-live__badge', 'clicked' === visitor.nudged ? text.clickedShort : text.sawShort ) );
				nudge.appendChild( document.createTextNode( ' ' + visitor.nudge ) );
				item.appendChild( nudge );
			}

			if ( config.pushes && config.pushes.length ) {
				item.appendChild( sender( visitor ) );
			}

			list.appendChild( item );

			// Add-ons add their own actions to a visitor, e.g. watching the recording.
			document.dispatchEvent( new CustomEvent( 'dealroot:live-visitor', { detail: { item: item, visitor: visitor } } ) );
		} );
	}

	// A message to this visitor, e.g. a nudge of Dealroot Pro, shown on their screen within
	// a few seconds.
	var open = '';

	function sender( visitor ) {
		var box = el( 'div', 'dealroot-live__send' );
		var toggle = el( 'button', 'button-link', text.send );
		var menu = el( 'div', 'dealroot-live__menu' );

		toggle.type = 'button';
		toggle.setAttribute( 'aria-expanded', open === visitor.id ? 'true' : 'false' );
		menu.hidden = open !== visitor.id;

		toggle.addEventListener( 'click', function () {
			open = open === visitor.id ? '' : visitor.id;
			menu.hidden = open !== visitor.id;
			toggle.setAttribute( 'aria-expanded', menu.hidden ? 'false' : 'true' );
		} );

		config.pushes.forEach( function ( push ) {
			var choice = el( 'button', 'dealroot-live__choice', push.label );
			choice.type = 'button';
			choice.addEventListener( 'click', function () {
				var body = new URLSearchParams();
				body.append( 'action', 'dealroot_live_push' );
				body.append( 'nonce', config.nonce );
				body.append( 'visitor', visitor.id );
				body.append( 'push', push.id );
				open = '';
				menu.hidden = true;

				window.fetch( config.ajaxUrl, { method: 'POST', credentials: 'same-origin', body: body } ).then( function ( response ) {
					return response.json();
				} ).then( function ( result ) {
					add( result && result.success ? 'pushed' : 'left', result && result.success ? format( text.pushed, push.label, who( visitor ) ) : text.notSent );
					renderFeed();
				} ).catch( function () {} );
			} );
			menu.appendChild( choice );
		} );

		box.appendChild( toggle );
		box.appendChild( menu );

		return box;
	}

	function renderFacts( visitors ) {
		var count = visitors.length;

		root.querySelector( '[data-live-count]' ).textContent = count.toLocaleString();
		root.querySelector( '[data-live-now]' ).textContent = text.now;
		root.querySelector( '[data-live-filling]' ).textContent = visitors.filter( function ( v ) {
			return 'filling' === v.state;
		} ).length;
		root.querySelector( '[data-live-ads]' ).textContent = visitors.filter( function ( v ) {
			return v.paid;
		} ).length;
		root.querySelector( '[data-live-mobile]' ).textContent = visitors.filter( function ( v ) {
			return 'mobile' === v.device;
		} ).length;
		root.classList.toggle( 'is-empty', 0 === count );
	}

	// One point per place: visitors now, how many fill in a form, how many sent one.
	function renderMap( visitors ) {
		if ( ! window.dealrootMapUpdate ) {
			return;
		}

		var places = {};

		visitors.forEach( function ( visitor ) {
			var key = visitor.c + '|' + visitor.city;

			if ( ! visitor.c ) {
				return;
			}

			if ( ! places[ key ] ) {
				places[ key ] = { c: visitor.c, name: visitor.where, area: visitor.city ? visitor.place.replace( visitor.city + ', ', '' ) : '', lat: visitor.lat, lon: visitor.lon, v: 0, l: 0, w: 0, url: '' };
			}

			places[ key ].v++;
			places[ key ].l += 'filling' === visitor.state ? 1 : 0;
			places[ key ].w += 'sent' === visitor.state ? 1 : 0;
		} );

		window.dealrootMapUpdate( Object.keys( places ).map( function ( key ) {
			return places[ key ];
		} ).sort( function ( a, b ) {
			return b.v - a.v;
		} ) );
	}

	function update() {
		var body = new URLSearchParams();
		body.append( 'action', 'dealroot_live' );
		body.append( 'nonce', config.nonce );

		window.fetch( config.ajaxUrl, { method: 'POST', credentials: 'same-origin', body: body } ).then( function ( response ) {
			return response.json();
		} ).then( function ( result ) {
			if ( ! result || ! result.success ) {
				throw new Error( 'live' );
			}

			failures = 0;
			root.classList.remove( 'is-offline' );

			var visitors = result.data.visitors || [];

			compare( visitors, result.data.leads || [] );
			renderFacts( visitors );
			renderList( visitors );
			renderMap( visitors );
			renderFeed();
		} ).catch( function () {
			failures++;
			root.classList.add( 'is-offline' );
			root.querySelector( '[data-live-now]' ).textContent = text.offline;
		} ).then( function () {
			// Slower while the tab is in the background or the connection fails.
			var wait = 'hidden' === document.visibilityState ? config.refresh * 4 : config.refresh * Math.min( 8, 1 + failures );
			window.setTimeout( update, wait );
		} );
	}

	update();
} )();
